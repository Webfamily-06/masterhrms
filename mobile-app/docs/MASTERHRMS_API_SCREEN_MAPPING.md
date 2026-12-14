# MasterHRMS — Complete Mobile API-to-Screen Mapping

> **Phase 4 Deliverable (Verified at HEAD `e6e90435`):** Complete verified mapping between all **62 Mobile Screens** (`329` client service methods across `241` unique API endpoint templates in `mobile-app/services/{api,hrms-api,chat-api}.ts`) and existing Backend Express routes (`server/src/routes/*.ts`: **178 route files / 3,437 mounted HTTP handlers**).
> **Verification Rule:** Zero endpoints invented. Every path, HTTP method, middleware requirement, and `API GAP` below was verified directly against `server/src/index.ts`, `server/src/routes/*.ts`, and `mobile-app/services/{api,hrms-api,chat-api}.ts`.

---

## 1. Transport, Auth, Tenant Isolation & Error Contract

### 1.1 Standard Headers Sent by `mobile-app/services/api.ts`
| Header | Value / Source | Purpose |
|---|---|---|
| `Authorization` | `Bearer <jwt>` (from `expo-secure-store`) | Verified by `requireAuth` (`server/src/middleware/auth.ts`) + DB `deviceSession` check |
| `x-client-platform` | `mobile` | Triggers backend Mobile Persona Enforcement (`SUPER_ADMIN_MOBILE_ACCESS_DENIED`) |
| `x-mobile-app` | `true` | Secondary mobile client identifier verified in `server/src/routes/auth.routes.ts:891-904` |
| `x-tenant-slug` | Active tenant slug (when resolved) | Optional tenant host resolution hint; never overrides JWT `tenantId` for non-super-admins |
| `x-pqc-signature` | Optional PQC proof (when issued) | Verified by `verifyJwtWithPqc` if token is not composite (`~`) |
| `Content-Type` / `Accept` | `application/json` (or `multipart/form-data` for uploads) | Standard JSON / binary payload negotiation |

### 1.2 Backend Middleware Enforcement Layers
1. **`requireAuth`** (`server/src/middleware/auth.ts`): Validates JWT signature, checks `deviceSession` (`revoked`, `expiresAt`, `userId`), enforces Host-to-JWT `TENANT_HOST_MISMATCH` (`403`), enforces workspace subscription status (`402 SUBSCRIPTION_EXPIRED` / `SUBSCRIPTION_SUSPENDED`), and attaches `req.user` (`userId`, `tenantId`, `roles`, `permissions`, `workspaceRole`).
2. **`resolveTenantContext`** (`server/src/middleware/tenant-context.middleware.ts`): Binds AsyncLocalStorage tenant DB context (`getTenantDb()`), preventing cross-tenant reads/writes.
3. **`requireHrOrAdmin`** (`server/src/middleware/hr-rbac.middleware.ts`): Enforces HR/Admin/Manager role or explicit `hrm.*` permissions on `/api/v1/hr/*` endpoints (`403 HR_ROLE_REQUIRED`).
4. **`requireEntitlement` / `requireAddon`** (`server/src/middleware/entitlements.ts`): Verifies Layer-1 Core Module (`hrms`, `crm`, `projects`, `commerce`, `finance`, `support`) and Layer-2 Add-on (`TenantAddon` active/trial) entitlements (`403 ENTITLEMENT_REQUIRED`).
5. **`resolveEmployee`** (`server/src/middleware/employee-context.middleware.ts` & `me-*.routes.ts`): Resolves `employeeId` strictly from `(req.user.tenantId, req.user.userId)` — never trusts client-supplied `employeeId`.

### 1.3 Standard HTTP Error Codes & Mobile Handling
| HTTP Status | Backend Code(s) | Required Mobile Behavior |
|---|---|---|
| `401` | `SESSION_EXPIRED`, `SESSION_REVOKED`, `SESSION_NOT_FOUND` | Single-flight refresh via `POST /api/v1/auth/refresh`; on failure clear SecureStore + `queryClient.clear()` + redirect to Session Expired / Login |
| `402` | `SUBSCRIPTION_EXPIRED`, `SUBSCRIPTION_SUSPENDED` | Show dedicated Subscription Inactive blocker screen (no fabricated data) |
| `403` | `SUPER_ADMIN_MOBILE_ACCESS_DENIED` | Hard block login / immediately sign out & display "Use Web Super Admin Portal" message |
| `403` | `HR_ROLE_REQUIRED`, `ENTITLEMENT_REQUIRED`, `TENANT_HOST_MISMATCH` | Render inline Restricted Access / Module Unavailable state; hide unauthorized nav entry |
| `409` | `ALREADY_DECIDED`, schedule/room `conflicts` | For approvals: refresh queue & show already-decided state; for calendar: show conflict banner + optional override |
| `422` / `400` | `VALIDATION_ERROR`, `EVENT_DATE_IN_PAST`, `INVALID_TIME_RANGE` | Render inline error next to affected control + error haptic (`notifyError()`) |
| `503` | `MAINTENANCE_MODE` | Show Maintenance Mode screen (`maintenanceMiddleware` in `server/src/middleware/maintenance.ts`) |

---

## 2. Master Mobile Screen-to-API Mapping Table

### 2.1 Auth, Tenant Resolution, Bootstrap & Security
| Mobile Screen | Existing API | HTTP Method | Request | Response Fields | Mutation | Permission |
|---|---|---|---|---|---|---|
| Workspace Config Sheet | `/api/v1/auth/public/tenant/resolve` | `GET` | `?slug=<slug>` | `id, name, slug, primaryColor, timezone, logoUrl` | Read | Public |
| Login Screen | `/api/v1/auth/login` | `POST` | `{ email, password, tenantSlug? }` | `token, refreshToken, sessionId, user, requires2fa, mfaToken, twoFactorMethod` | Auth Login | Public (blocks `super_admin` on mobile `403`) |
| 2FA / OTP Screen | `/api/v1/auth/verify-otp` | `POST` | `{ mfaToken, code }` | `token, refreshToken, sessionId, user` | Auth Verify | Pending MFA |
| 2FA / OTP Screen | `/api/v1/auth/resend-otp` | `POST` | `{ mfaToken }` | `{ success, maskedEmail }` | Resend OTP | Pending MFA |
| Forgot Password | `/api/v1/auth/forgot-password` | `POST` | `{ email }` | `{ success, message }` | Request Reset | Public |
| Forgot Password (OTP) | `/api/v1/auth/verify-reset-otp` | `POST` | `{ email, otp }` | `{ resetToken, verified }` | Verify OTP | Public |
| Forgot Password (Reset) | `/api/v1/auth/reset-password` | `POST` | `{ email, resetToken, newPassword }` | `{ success }` | Reset Password | Public |
| Biometric Unlock / Auto-Refresh | `/api/v1/auth/refresh` | `POST` | `{ refreshToken, sessionId }` | `token, refreshToken, sessionId` | Rotate Session | Active DeviceSession |
| App Bootstrap (Target) | `/api/v1/auth/me` | `GET` | Auth headers | `user, roles, workspaceRole, permissions[], coreModules[], activeAddons[], enabledModules[], allowedDashboards[]` | Read (Hydrate RBAC) | `requireAuth` |
| App Bootstrap (Current) | `/api/v1/mobile/bootstrap` | `GET` | Auth headers | `tenantId, userId, branding, modules[], enabledModuleKeys[], offlinePolicy, counts` | Read | `requireAuth` + `resolveTenantContext` |
| Push Registration | `/api/v1/mobile/push/register` | `POST` | `{ deviceId, platform, pushToken, appVersion, deviceName }` | `{ deviceId, maskedToken, platform, registeredAt }` | Register Device | `requireAuth` + `resolveTenantContext` |
| Push Unregister / Logout | `/api/v1/mobile/push/:deviceId` | `DELETE` | Path `:deviceId` | `{ success }` | Unregister | `requireAuth` + `resolveTenantContext` |
| Logout | `/api/v1/auth/logout` | `POST` | `{ sessionId? }` | `{ success }` | Revoke Session | `requireAuth` |

### 2.2 Employee Core Tabs & Self-Service (`/me/*`)
| Mobile Screen | Existing API | HTTP Method | Request | Response Fields | Mutation | Permission |
|---|---|---|---|---|---|---|
| Employee Home Tab | `/api/v1/me/dashboard` | `GET` | — | `employee, attendanceToday, attendanceSummary, leaveBalance, shiftToday, tasks, meetings, notifications, teamBirthday, nextHoliday, announcements, metrics` | Read | `requireAuth` (Employee) |
| Employee Home Widgets | `/api/v1/me/dashboard/masterhrms-widgets` | `GET` | — | `attendanceRings, nextPayroll, leaveSummary, quickMetrics` | Read | `requireAuth` (Employee) |
| Attendance Tab (Punch) | `/api/v1/me/attendance/punch` | `POST` | `{ type, captureMode, latitude, longitude, selfieBase64?, note? }` | `record, attendanceToday, status` | Punch In/Out (invalidates `dashboard`, `attendance-records`) | `requireAuth` (Employee) |
| Attendance Tab (Records) | `/api/v1/me/attendance/records` | `GET` | `?month=&year=&page=&limit=` | `records[]` (`date, checkIn, checkOut, workedMinutes, status, lateMinutes, overtimeMinutes`) | Read | `requireAuth` (Employee) |
| Attendance Tab (Breaks) | `/api/v1/me/attendance/break` | `GET` / `POST` | `POST: { action: 'start'\|'end', breakType? }` | `onBreak, activeBreak, totalBreakMinutes, breaks[]` | Toggle Break | `requireAuth` (Employee) |
| Offline Punch Sync | `/api/v1/mobile/sync-offline-punches` | `POST` | `{ punches: OfflinePunchItem[] }` (max 50) | `synced[], duplicates[], rejected[]` | Batch Sync (idempotent UUID) | `requireAuth` + `resolveTenantContext` |
| ESS Timesheet & Regularization | `/api/v1/me/attendance/timesheets` | `GET` / `POST` | `POST: { date, projectId?, hours, taskSummary }` | `timesheets[]` | Submit Timesheet | `requireAuth` (Employee) |
| ESS Regularization | `/api/v1/me/attendance/regularizations` | `GET` / `POST` | `POST: { date, requestedCheckIn, requestedCheckOut, reason }` | `regularizations[]` | Submit Regularization | `requireAuth` (Employee) |
| ESS WFH & Overtime | `/api/v1/me/attendance/requests` | `GET` / `POST` | `POST: { requestType: 'wfh'\|'overtime', date, hours?, reason }` | `requests[]` | Submit Request | `requireAuth` (Employee) |
| ESS Shifts & Policies | `/api/v1/me/attendance/shifts`, `/api/v1/me/attendance/policies` | `GET` | — | `shifts[], policies[]` | Read | `requireAuth` (Employee) |
| ESS Leave Hub | `/api/v1/me/leave/applications`, `/api/v1/me/leave/balances`, `/api/v1/me/leave/types` | `GET` | `?status=&year=` | `applications[], balances[], types[]` | Read | `requireAuth` (Employee) |
| ESS Leave Apply / Cancel | `/api/v1/me/leave/applications` (`POST`), `/api/v1/me/leave/applications/:id/cancel` (`POST`) | `POST` | `{ leaveTypeId, startDate, endDate, halfDay?, reason }` | `application` | Apply / Cancel (invalidates `leave-*`, `dashboard`) | `requireAuth` (Employee) |
| ESS Team Leave & Comp-Off | `/api/v1/me/leave/team-calendar`, `/api/v1/me/leave/policies`, `/api/v1/me/leave/encashment-compoff/overview` | `GET` | — | `leaves[], policies[], compOffBalance, encashmentRequests[]` | Read | `requireAuth` (Employee) |
| ESS Payroll & Payslips | `/api/v1/me/payroll/payslips`, `/api/v1/me/payroll/salary-structure`, `/api/v1/me/payroll/statutory-forms` | `GET` | `?year=&fy=` | `payslips[]` (`month, netPay, grossPay, deductions, pdfUrl`), `components[]`, `forms[]` | Read (Confidential) | `requireAuth` (Employee own only) |
| ESS Tax Declarations | `/api/v1/me/payroll/tax-declarations` | `GET` / `POST` | `POST: { financialYear, regime, investments[] }` | `declarations[]` | Save Tax Declaration | `requireAuth` (Employee own only) |
| ESS EWA (Add-on) | `/api/v1/me/ewa/overview`, `/api/v1/me/ewa/request` | `GET` / `POST` | `POST: { amount }` | `eligibility { eligible, maxEligibleInr }, requests[]` | Request Drawdown | `requireAuth` + addon `earned-wage-access` |
| ESS Expenses & Loans | `/api/v1/me/payroll/reimbursements`, `/api/v1/me/payroll/loans` | `GET` / `POST` | `POST: { category, amount, date, description, receiptUrl? }` | `reimbursements[], loans[]` | Submit Claim / Loan | `requireAuth` (Employee) |
| ESS Benefits (Add-on) | `/api/v1/me/benefits/plans`, `/api/v1/me/benefits/enrollments` | `GET` / `POST` | `POST: { planId, dependents? }` | `plans[], enrollments[], esopGrants[]` | Enroll Benefit | `requireAuth` + addon `benefits-admin` |
| ESS Performance & OKRs | `/api/v1/me/performance/reviews`, `/api/v1/me/performance/goals`, `/api/v1/me/performance/cycles`, `/api/v1/me/appraisals` | `GET` / `POST` | `POST /goals: { title, targetValue, dueDate }` | `reviews[], goals[], cycles[], appraisals[]` | Create/Update Goal & Self-Review | `requireAuth` (Appraisals gated by `appraisal-cycles`) |
| ESS Training & LMS | `/api/v1/me/training/programs`, `/api/v1/me/training/sessions`, `/api/v1/me/training/certifications` | `GET` / `POST` | `POST /enroll: { programId }` | `programs[], sessions[], certifications[]` | Enroll Course | `requireAuth` (Employee) |
| ESS Documents & Policies | `/api/v1/me/documents`, `/api/v1/me/documents/contracts`, `/api/v1/me/documents/acknowledgements`, `/api/v1/me/documents/requests` | `GET` / `POST` | `POST /acknowledge`, `POST /requests: { letterType, reason }` | `documents[], contracts[], acknowledgements[], requests[]` | Acknowledge / Request Letter | `requireAuth` (Employee) |
| ESS Assets | `/api/v1/me/assets`, `/api/v1/me/assets/requests` | `GET` / `POST` | `POST /requests: { assetType, justification }` | `assets[], requests[]` | Request Asset | `requireAuth` (Employee) |
| ESS People, News & Kudos | `/api/v1/me/directory`, `/api/announcements`, `/api/v1/me/engagement/kudos` | `GET` / `POST` | `POST /kudos: { recipientId, badge, message }` | `employees[], announcements[], kudos[]` | Send Kudos | `requireAuth` (Kudos gated by `engagement-suite`) |
| ESS Profile & Change Requests | `/api/v1/me/profile`, `/api/v1/me/profile/change-requests` | `GET` / `POST` | `POST /change-requests: { fieldGroup, proposedValues, reason }` | `profile, changeRequests[]` | Submit Change Request | `requireAuth` (Employee own only) |
| ESS Support & POSH | `/api/helpdesk/tickets`, `/api/v1/me/posh/complaints` | `GET` / `POST` | `POST: { subject, category, description, isConfidential? }` | `tickets[], complaints[]` | Create Ticket / Confidential POSH | `requireAuth` (POSH gated by `posh-compliance`) |
| ESS Lifecycle & Internal Jobs | `/api/v1/me/lifecycle/{awards,promotions,transfers,warnings,trips,complaints}`, `/api/v1/me/recruitment/{job-postings,interviews,assessments}` | `GET` / `POST` | `POST /trips`, `POST /complaints`, `POST /resignation` | Domain lists & statuses | Submit Trip/Complaint/Resignation | `requireAuth` (Employee) |
| ESS Notifications | `/api/v1/me/notifications`, `/api/v1/me/notifications/:id/read` | `GET` / `PATCH` | Path `:id` | `notifications[], unreadCount` | Mark Read | `requireAuth` (Employee) |
| Manager Team Approvals | `/api/v1/mobile/approvals/unified`, `/api/v1/mobile/approvals/:id/decision` | `GET` / `POST` | `POST: { decision: 'approved'\|'rejected', comment? }` | `items[], summary, canApprove` | Decide Approval (`409` idempotent) | `requireAuth` + Manager/HR approval perms |

### 2.3 HR Workspace & Operations (`/hr/*`)
| Mobile Screen | Existing API | HTTP Method | Request | Response Fields | Mutation | Permission |
|---|---|---|---|---|---|---|
| HR Dashboard (Home) | `/api/v1/hr/dashboard`, `/api/v1/hr/dashboard/masterhrms-widgets` | `GET` | — | `headcount, attendance, pendingApprovals, payroll, attrition, enps, whosOut, onboarding, openRoles, orgChart` | Read | `requireHrOrAdmin` (`hrm.dashboard.view`) |
| HR Widget Quick Actions | `/api/hr/dashboard/masterhrms-widgets/leave/:id/decision`, `/payroll/:id/approve`, `/nudge` | `POST` | `{ decision }` / `{ employeeId }` | `{ success, updated }` | Interactive Approve/Nudge | `requireHrOrAdmin` |
| HR Approvals Hub | `/api/v1/mobile/approvals/unified`, `/api/v1/hr/requests/profile-changes` | `GET` / `POST` | `?status=pending`, `POST /:id/approve\|reject` | `items[], profileChanges[]` | Approve / Reject | `requireHrOrAdmin` (`hrm.manage`) |
| HR Employee Directory | `/api/v1/hr/employees`, `/api/v1/hr/employees/:id`, `/api/v1/hr/organization/structure` | `GET` | `?search=&departmentId=&status=&page=&limit=` | `employees[]` (`id, userId, fullName, email, phone, designation, department, status, avatarUrl`), `departments[]` | Read (opens direct Chat via `/api/chat/conversations/direct`) | `requireHrOrAdmin` (`hr.employees.view`) |
| HR Attendance & Shifts | `/api/v1/hr/attendance/live`, `/records`, `/regularizations`, `/overtime`, `/shifts` | `GET` / `POST` | `?date=&status=`, `POST /regularizations/:id/approve\|reject` | `summary, records[], regularizations[], overtime[], shifts[]` | Approve/Reject Regularization & OT | `requireHrOrAdmin` (`hrm.attendance.*`) |
| HR Leave Management | `/api/v1/hr/leave/applications`, `/balances`, `/types`, `/encashment-compoff` | `GET` / `POST` | `?status=`, `POST /applications/:id/approve\|reject` | `applications[], balances[], types[]` | Approve/Reject Leave | `requireHrOrAdmin` (`hrm.leave.*`) |
| HR Payroll, Claims & EWA | `/api/v1/hr/payroll/runs`, `/payslips`, `/reimbursements`, `/loans`, `/components`, `/api/v1/hr/ewa/requests` | `GET` / `POST` | `POST /reimbursements/:id/approve\|reject`, `POST /ewa/requests/:id/decision` | `runs[], payslips[], reimbursements[], loans[], components[], ewaRequests[]` | Approve Claims/Loans/EWA (Payroll Run creation remains Desktop or explicit hold-to-approve) | `requireHrOrAdmin` (`payroll.*`) |
| HR Recruitment & ATS | `/api/v1/hr/recruitment/job-postings`, `/candidates`, `/interviews`, `/offers`, `/api/v1/hr/preboarding` | `GET` / `POST` / `PATCH` | Stage update / interview feedback | `jobPostings[], candidates[], interviews[], offers[]` | Update Stage / Feedback | `requireHrOrAdmin` (`hrm.recruitment.*`) |
| HR Performance & Appraisals | `/api/v1/hr/performance/cycles`, `/reviews`, `/goals`, `/api/v1/hr/appraisals` | `GET` | `?cycleId=` | `cycles[], reviews[], goals[], appraisals[]` | Read / Submit Manager Rating | `requireHrOrAdmin` (`hrm.performance.*`) |
| HR Training & LMS | `/api/v1/hr/training/programs`, `/sessions`, `/enrollments` | `GET` | — | `programs[], sessions[], enrollments[]` | Read / Attendance Mark | `requireHrOrAdmin` (`hrm.training.*`) |
| HR Lifecycle & Exits | `/api/v1/hr/lifecycle/{resignations,probation,trips,complaints,transfers,promotions,warnings}` | `GET` / `POST` | `POST /resignations/:id/approve`, `POST /trips/:id/approve` | Lifecycle lists & statuses | Approve Resignation / Trip / Resolve Complaint | `requireHrOrAdmin` (`hrm.lifecycle.*`) |
| HR Assets | `/api/v1/hr/assets`, `/api/v1/hr/assets/requests` | `GET` / `POST` | `POST /requests/:id/approve\|reject` | `assets[], requests[]` | Approve/Assign Asset | `requireHrOrAdmin` (`hrm.assets.*`) |
| HR Documents & Letters | `/api/v1/hr/documents`, `/contracts`, `/letters` | `GET` / `POST` | `POST /letters/:id/approve` | `documents[], contracts[], letters[]` | Approve/Issue Letter | `requireHrOrAdmin` (`hrm.documents.*`) |
| HR Organization & Broadcasts | `/api/v1/company-profile`, `/api/v1/hr/organization/{branches,departments,holidays}`, `/api/announcements` | `GET` / `POST` / `PUT` | `POST /announcements: { title, content, priority }`, `PUT /company-profile` | `companyProfile, branches[], departments[], holidays[], announcements[]` | Publish Announcement / Update Company Profile | `requireHrOrAdmin` (`hrm.organization.*`) |
| HR Compliance & POSH | `/api/v1/hr/posh-compliance/cases`, `/api/v1/compliance/summary` | `GET` | — | `cases[], complianceScore, filings[]` | Read (Confidential) | `requireHrOrAdmin` + addon `posh-compliance` |
| HR Analytics & Reports | `/api/v1/hr/dashboard`, `/api/v1/smart-reports/summary`, `/api/v1/hr/people-analytics-ai/overview` | `GET` | `?period=` | `headcountTrend, attritionRate, attendanceAvg, leaveUtilization` | Read-only | `requireHrOrAdmin` (`hrm.reports.view`) |

### 2.4 Shared Collaboration & Core Super-App Modules
| Mobile Screen | Existing API | HTTP Method | Request | Response Fields | Mutation | Permission |
|---|---|---|---|---|---|---|
| Team Chat Hub, Thread, Media Preview & Gallery | `/api/chat/conversations`, `/api/chat/conversations/direct`, `/api/chat/conversations/:id/messages`, `/api/chat/messages`, `/api/chat/media/upload`, `/api/chat/groups`, `/api/chat/contacts`, `/api/chat/presence` | `GET`/`POST`/`PATCH`/`DELETE` | Message text, staged media upload + captions, swipable gallery download/react/delete, voice notes, location, replies, forwards | `conversations[], messages[], contacts[], groups[], presence, attachmentUrl` | Send/Edit/Delete/React/Forward/Pin/Upload | `requireAuth` (non-SuperAdmin) |
| Audio/Video Calling, Screen Share & In-Call Room Chat | `/api/calls/invite`, `/api/calls/:id/{accept,reject,cancel,end,signal,signals,media-state,chat,heartbeat,reconnect,invite-colleague,status}`, `/api/calls/pending`, `/api/calls/ice-servers`, `/api/calls/history`, `/api/pusher/config` | `GET`/`POST` | WebRTC SDP/ICE relay + serverless DB signal/chat/status poll (`GET /:id/signals?after=`), ephemeral in-call chat (`POST /:id/chat`), media-state (`screen-share`/`mute`/`hold`), Android 14/15 `MediaProjectionService` | `callId, callStatus, signals[], mediaStates[], chatMessages[], participants[], iceServers, pusherConfig` | Call lifecycle, WebRTC signaling & ephemeral in-call chat | `requireAuth` (non-SuperAdmin) |
| Unified Calendar (HR & Employee) | `/api/calendar/events`, `/api/v1/hr/calendar/events`, `/api/v1/me/calendar/events`, `/api/calendar/categories`, `/api/calendar/rooms`, `/api/calendar/eligible-recipients`, `/api/calendar/events/:id/{rsvp,cancel}` | `GET`/`POST`/`PUT`/`DELETE` | `?startDate=&endDate=`, Create/Edit event payload (title, date, time, room, meetingLink, visibility, recurrenceRule, sharedWith, reminders) | `events[], categories[], rooms[], recipients[]` | Create/Edit/Cancel/Delete/RSVP (`409` conflict handling) | `requireAuth` (HR composite requires `requireHrOrAdmin`) |
| Projects (Core Module) | `/api/projects/workspace`, `/api/projects/:id`, `/api/projects/:id/tasks` | `GET`/`POST`/`PATCH` | Task title, status, priority, dueDate, assignee | `projects[], tasks[], milestones[]` | Create/Update Task | `requireAuth` + module `projects` + `project.*` |
| CRM Leads (Core Module) | `/api/crm/leads`, `/api/crm/leads/:id/stage` | `GET`/`POST`/`PATCH` | Lead contact, source, value, stage | `leads[], pipelineSummary` | Create Lead / Move Stage | `requireAuth` + module `crm` + `crm.leads.*` |
| Field Sales (Core Module) | `/api/sales`, `/api/dashboard/masterhrms-widgets/sales-crm` | `GET`/`POST` | Customer, items[], total | `orders[], salesMetrics` | Create Field Order | `requireAuth` + module `commerce` + `sales.*` |
| Support Tickets (Core Module) | `/api/helpdesk/tickets`, `/api/helpdesk/tickets/:id/reply` | `GET`/`POST` | Subject, priority, category, reply body | `tickets[], thread[]` | Create Ticket / Reply | `requireAuth` + module `support` + `support.tickets.*` |
| Tasks, Reminders, To-Do | `/api/todos`, `/api/v1/internal-reminders`, `/api/v1/me/todo/items` | `GET`/`POST`/`PUT`/`DELETE` | Title, priority, dueAt, completed | `todos[], reminders[]` | Create/Complete/Dismiss | `requireAuth` |

---

## 3. Verified `API GAP` Register (Do NOT Mock or Fabricate)

| # | Target Mobile Capability | Current Status in Repo | Classification | Recommendation |
|---|---|---|---|---|
| GAP-1 | Per-user HRMS Mobile Notification Preference Toggles (`attendance`, `leave`, `payroll`, `overtime`, `announcements` in `talento/[section].tsx`) | No `/api/v1/me/notifications/preferences` endpoint exists (only `/api/chat/user-preferences` and `/api/projects/notifications/preferences`) | **`API GAP`** | Hide fake toggles until backend adds user notification preferences, or scope UI strictly to Chat & Project notification preferences that already have live endpoints. |
| GAP-2 | HR Mobile Workday Schedule (`Mon–Sun` working-days toggle in `talento/[section].tsx`) | No standalone `/api/v1/hr/workday-schedule` endpoint; workdays live inside Shift/Attendance Policy configuration (`/api/v1/hr/attendance/shifts` & `/policies`) | **`API GAP` (UI mismatch)** | Remove local-only fake switches; display read-only shift schedules from `/api/v1/hr/attendance/shifts` and route configuration edits to Web CMS. |
| GAP-3 | HR Mobile Individual Payroll Adjustment Save (`bonus` / `deduction` in `talento/[section].tsx` `payroll-detail`) | No quick mobile single-employee ad-hoc bonus/deduction PATCH endpoint (payroll adjustments happen inside draft Payroll Runs via `/api/payroll/runs/:id/...`) | **`API GAP` (UI mismatch)** | Replace fake local-only `Save Payroll Adjustments` screen with read-only Payslip / Salary Structure breakdown from `/api/v1/hr/payroll/payslips` & `/salaries`. |
| GAP-4 | Dedicated Mobile App Minimum-Version / Force-Update Policy Endpoint | `/api/v1/public/app-config` returns branding/maintenance config, but does not expose `minAndroidVersion` / `minIosVersion` / `forceUpdate` fields | **`API GAP`** | Mark Force Update check as dependent on adding version keys to existing `app-config` payload; handle HTTP `503` maintenance immediately. |
| GAP-5 | Server-Side Pagination on Several `/me/*` & `/hr/*` List Routes | `/api/v1/hr/employees` & `/api/chat/conversations/:id/messages` support `page`/`limit`/`before`; several `/me/*` list endpoints return unpaginated arrays | **Partial Pagination Gap** | Pass `page` & `limit` wherever supported (`employees`, `attendance/records`, `audit-logs`, `messages`, `calls/history`) and virtualize client lists with `@shopify/flash-list` for bounded arrays. |

---

## 4. Query Key & Cache Invalidation Contract (Verified Live at `e6e90435`)

`mobile-app/services/query-client.ts` enforces automatic tenant + user cache partitioning across **all 316 TanStack Query call sites** via a custom `queryKeyHashFn` bound to `useAppStore` (`registerQueryScopeResolver`):
```ts
// Automatic hash partitioning inside mobile-app/services/query-client.ts:
hashKey(['t', tenantId || 'anon', 'u', userId || 'anon', ...queryKey])
```
- **On `signOut()` or `401 SESSION_EXPIRED`:** `useAppStore.signOut()` invokes `clearAllQueryCaches()` (`appQueryClient.clear()`) and resets `useChatStore`, ensuring zero tenant/user data leaks across sessions.
- **Note on `app/apps/{leads,projects,sales,tickets,ticket-detail}.tsx`:** These 5 screens currently fetch via manual `useState/useEffect` rather than TanStack Query and should be migrated to `useQuery` so they inherit automatic tenant-partitioned caching and retry behavior.
- **Mutation Invalidation Map:**
  - Punch In/Out / Break → invalidate `['t', tid, 'u', uid, 'me-dashboard']`, `['t', tid, 'u', uid, 'me-attendance-records']`, `['t', tid, 'u', uid, 'me-break-state']`
  - Leave Apply/Cancel → invalidate `['t', tid, 'u', uid, 'me-leaves']`, `['t', tid, 'u', uid, 'me-dashboard']`
  - HR/Manager Approval Decision → invalidate `['t', tid, 'u', uid, 'approvals-unified']`, `['t', tid, 'u', uid, 'hr-dashboard']`, `['t', tid, 'u', uid, 'hr-leave-applications']`, `['t', tid, 'u', uid, 'hr-regularizations']`
  - Calendar Create/Edit/Cancel/Delete/RSVP → invalidate `['t', tid, 'u', uid, 'calendar-events']`, `['t', tid, 'u', uid, 'calendar-composite-events']`
  - Profile Change Request → invalidate `['t', tid, 'u', uid, 'me-profile-requests']`, `['t', tid, 'u', uid, 'hr-profile-changes']`
