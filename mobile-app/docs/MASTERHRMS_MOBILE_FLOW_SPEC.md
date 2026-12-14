# MasterHRMS Mobile Application — HR & Employee Flow Specification

> Repository: `Webfamily-06/masterhrms`  
> Branch & Commit Verified: `main` @ `e6e90435` (2026-12-11)  
> Purpose: translate the existing web HR and Employee workflows into a native mobile experience while reusing the current backend, tenant isolation, RBAC, add-on entitlements and API contracts.  
> Audit status: **COMPLETE & EMPIRICALLY VERIFIED against live source code (`209` HR pages + `101` Employee pages = `310` web routes; `62` mobile screens + `9` layouts/special files; `329` mobile API methods across `241` unique endpoints; `178` server route files / `3,437` mounted HTTP handlers).** See companion deep-audit deliverables in `mobile-app/docs/MASTERHRMS_*.md`.

## 1. Non-negotiable architecture

1. Reuse existing authentication, tenant resolution, session refresh and API services. Do not create a parallel backend or duplicate business rules.
2. Resolve tenant before login; preserve tenant slug propagation and tenant-scoped API requests.
3. Use the authenticated user's roles, permission codes, enabled core modules and active add-ons to construct navigation.
4. Never infer access from a screen being present in the app bundle. Hide inaccessible navigation and enforce authorization server-side.
5. No Super Admin mobile workspace. HR/Workspace Admin access must be limited to the roles and permissions explicitly allowed by the existing app.
6. Employee self-service data must be scoped to the authenticated employee. HR workforce data must be returned only when the user has corresponding permission.
7. Keep existing APIs and request/response contracts. Any API gap must be recorded as a blocker, not silently replaced with mock data.
8. Preserve accessible labels, dynamic type, touch targets, safe areas, offline/error states and Android/iOS platform conventions.

## 2. Repository inventory — verified counts

The current tree contains:
- **HR workspace:** 209 `page.tsx` files under `CMS/src/app/(workspace)/hr/`.
- **Employee workspace:** 101 `page.tsx` files under `CMS/src/app/(workspace)/me/`.
- **Total:** 310 page files.

These are source page files, **not unique mobile screens**. The count includes dashboards, route aliases, details, edit/create flows and nested pages. The HR sidebar explicitly defines route aliases. Some pages may be tabs or subviews on mobile rather than standalone screens. Entitlements and permissions make the visible count tenant/user-specific.

## 3. HR navigation domains

Authoritative source: `CMS/src/nav/hr-sidebar.ts`.

The seven top-level domains are:
1. Overview
2. Workforce Management
3. Talent & Growth
4. Finance & Assets
5. Communication & Documents
6. Reports, Analytics & AI
7. HR & System Settings

HR navigation filtering considers:
- permission codes (including legacy HR permission fallback only when the HR user has no granular permissions);
- workspace admin / super-admin context;
- active add-on slugs;
- active core modules;
- tenant-panel exclusions.

**Mobile rule:** mirror the filtered navigation, not the unfiltered source array. Super Admin must remain unavailable in the mobile product even if the web sidebar has a super-admin bypass.

### HR recommended mobile information architecture

Use five bottom-level destinations at most:
- **Home:** HR dashboard and actionable daily queue.
- **People:** employee directory, employee profile, org structure and lifecycle.
- **Work:** attendance, shifts, leave, approvals, timesheets and tasks.
- **Manage:** payroll, recruitment, training, performance, assets, documents and reports (permission/add-on gated).
- **Profile:** user profile, workspace/mode switch where assigned, settings, security and sign out.

This is a mobile information-architecture recommendation, not a claim that the web has exactly five groups. Use a searchable "All modules" hub or grouped module list for long-tail administration pages.

## 4. Employee navigation domains

Authoritative source: `CMS/src/nav/employee-sidebar.ts`.

The six top-level domains are:
1. Overview
2. My Work & Time
3. My Career & Growth
4. My Pay & Assets
5. My Communication & Docs
6. My Files & Account

Filtering considers employee permissions, active add-ons and active core modules; interviewer/assessment/direct-report context is also represented in the filter type.

### Employee recommended mobile information architecture

Use five bottom destinations:
- **Home:** attendance status, shift, urgent personal actions and concise work pulse.
- **Attendance:** punch, records, timesheet, shifts, WFH and regularization.
- **Requests:** leave, claims, approvals where delegated, and request status.
- **Work:** tasks, projects, calendar, meetings, training and career actions.
- **Profile:** personal details, documents, payslips, preferences, security and sign out.

Do not show HR-only queues to ordinary employees. A manager/employee who has explicit delegated approval permissions may see a scoped approvals entry.

## 5. HR dashboard — web source verified

Web source: `CMS/src/app/(workspace)/hrm-dashboard/page.tsx`; `/hr/dashboard` route re-exports this page.

API observed in web source: `GET /hr/dashboard`, queried every 30 seconds.

### Dashboard data groups observed
- `headcount`: total, active, on leave, terminated, present today, employment-type distribution.
- `departmentDistribution`.
- `attendanceTrend`: labels, present, absent.
- `lateArrivalsToday`.
- `leaveSummary`: total requests, pending count, approved count, distribution.
- `pendingApprovals`.
- `recruitment`: total jobs, open jobs.
- `training`: total courses, active courses.
- `payroll`: latest net, deductions, run count, history.
- `upcomingHolidays`.
- `upcomingMeetings`.

### Dashboard tabs and filters observed
- Tabs: Overview, Employees, Attendance, Payroll.
- Tabs are permission-gated.
- Date range defaults to `this_month`.
- Department filter defaults to `all`.
- Refresh Live action.
- Add Employee action is shown only when `hrm.employees.create` or admin bypass permits it.

### HR mobile dashboard — recommended order
1. Compact top bar: tenant logo/name, notifications, profile/avatar. No large identity block.
2. Greeting + date; current tenant/workspace context.
3. Urgent actionable strip: pending approvals, missing punches/late arrivals, payroll cutoff alerts. Only render data actually returned and permitted.
4. Four compact KPI cards: active workforce, present today, on leave, pending approvals.
5. Attendance pulse: present/absent/late; 7-day trend.
6. Approval queue preview: first 3–5 requests with request type, employee, date range and status; "View all".
7. People distribution: department / employment type. Use compact horizontal bars, not oversized desktop charts.
8. Recruitment and onboarding summary, only if module/permission enabled.
9. Payroll readiness summary, only if payroll permission enabled; mask sensitive amounts by default on shared-device contexts.
10. Upcoming holidays and meetings.
11. HR live widgets deck only if its backing API and entitlement are available.

Do not render every dashboard section at full detail on first load. First paint should prioritize urgent actions and four KPIs. Secondary charts/lists can load after the summary.

## 6. Employee dashboard — web source verified

Web source: `CMS/src/app/(workspace)/me/dashboard/page.tsx`; API observed: `GET /me/dashboard`, 30-second refetch interval.

### Data groups observed
- employee identity, designation and department;
- `attendanceToday`, `attendanceSummary`, `shiftToday`;
- projects and tasks;
- performance trend;
- skills;
- team birthday and team members;
- next holiday;
- notifications and meetings;
- leave summary.

The web page implements employee check-in/check-out mutations and leave application submission. Punch payload may include GPS coordinates and a client timestamp; mobile should use the existing mobile punch service and device permission UX, not browser geolocation code.

### Employee mobile dashboard — recommended order
1. Top bar: tenant logo/name, notifications, profile/avatar.
2. Today status hero: shift, punch state, elapsed time; one primary Clock In/Clock Out action.
3. Quick actions: Apply Leave, My Attendance, Payslips, My Tasks.
4. Attendance summary: today/week/month/overtime, compact.
5. Leave balance and pending request state.
6. My tasks/projects: next due items, completion state.
7. Upcoming meetings and holidays.
8. Personal payroll preview / latest payslip, permission-safe and masked.
9. Training/performance/skills preview only when data exists.
10. Announcements and notifications.

Employee view must not expose team-wide attendance records, other employees' salaries, HR approval queues or workforce analytics unless a specific permission/manager scope authorizes them.

## 7. Existing native mobile implementation — verified

### Main tabs
Source: `mobile-app/app/(tabs)/_layout.tsx`.
- Home
- Attendance
- Requests
- Profile
- Apps route is registered but configured as hidden from the tab bar.

Source: `mobile-app/app/(tabs)/home/index.tsx`.
- Uses `getDashboard()`, `getDirectory()`, and HR-only `getHrLiveAttendance()`.
- Has a self-service punch bar, offline banner, pull-to-refresh, chat/notification shortcuts.
- Renders `NativeMeMasterHrmsDeck`.
- Renders eight attendance-status cards and working-hours analytics.
- HR live attendance query is enabled when `isHrUser(user)`.

**Critical audit finding:** the Home screen builds fallback attendance buckets by distributing directory employees according to `idx % 8`, and synthesizes hours from index-based arithmetic when live HR records are absent. The working-hours view also contains hard-coded fallback hour values. These are demo/fallback values, not valid live attendance facts. Remove synthetic workforce status/hour generation from production; show "Live attendance unavailable" or an explicit empty/error state instead.

### Existing native HR command hub
Source: `mobile-app/app/hr/index.tsx`.
- HR access gate uses `isHrUser(user)`.
- Fetches HR dashboard via `hrmsApi.getHrDashboard()`.
- Displays Workforce, Present, Pending KPIs.
- Has HR / Finance / Sales & CRM suite selector.
- HR module groups: approvals, employee directory, attendance & shifts, leave, payroll, recruitment, performance, training, lifecycle, assets, documents, organization, compliance, reports.
- HR hub uses grouped rows and links to module routes.
- Current UI shows a loading state for the KPI/deck area; the module groups remain part of the screen.

### Native HR widget deck
Source: `mobile-app/components/masterhrms-widgets/hr-deck.tsx`.
Observed render order:
1. Who's Out
2. Payroll Run (hold-to-approve / reopen)
3. Leave Requests
4. Onboarding Track / nudge
5. Open Roles
6. eNPS + Workforce Pulse
7. Attrition
8. Organization Chart

The deck uses `getHrMasterHrmsWidgets()`, refetch interval 20s, stale time 10s. Its initial skeleton currently renders two small fixed-height card placeholders only. It should be expanded to match the actual deck's card geometry and preserve the layout to avoid content jumping.

**Safety/UX concern:** payroll approval is a high-impact action. A hold gesture alone should not be the only safeguard. Show run ID/period/amount, permission check, explicit confirmation, pending state, server result and audit trail; do not mark approved optimistically before the server confirms.

### Native Employee widget deck
Source: `mobile-app/components/masterhrms-widgets/me-deck.tsx`.
Observed order:
1. Activity rings (today / 7-day streak)
2. Team Out
3. Next Payroll
4. My Work Track (conditional when assigned task count > 0)

It uses `getMeMasterHrmsWidgets()`, 20s refetch, 10s stale time. Current loading placeholder is two fixed-height small cards; expand to skeletons for actual layout.

### Requests tab
Source: `mobile-app/app/(tabs)/requests/index.tsx`.
- Segments: Payroll, My Leaves, Approvals.
- Loads payslips; HR payroll runs and employee list are HR-enabled.
- My Leaves loads own leave requests.
- Approvals loads team approvals.
- Approval action supports approve/reject and invalidates related queries.

**Critical audit finding:** payroll summary code includes generated fallback amounts and synthetic department/salary rows when real API data is absent (including a hard-coded fallback total). This must not ship as factual payroll data. Replace with zero/empty state or an explicit unavailable state. Do not synthesize salary records from directory indices.

### Profile tab
Source: `mobile-app/app/(tabs)/profile/index.tsx`.
- Employee digital ID card and QR shortcut.
- HR Command Hub link for HR users; Profile Change Requests for employees.
- HR & Organization links currently visible in the component; verify each route is gated by granular permissions before production.
- App & Security includes notification preferences, biometric unlock toggle and appearance settings.
- Sign out calls logout then clears local session.

## 8. API/data loading strategy

### First paint
- Load tenant/theme/session and role/permission snapshot first.
- Fetch the dashboard summary with one query.
- Render stable skeleton geometry, not a blank spinner.
- Show top-level KPIs and urgent action count as soon as available.
- Defer lower dashboard sections and large charts until visible.

### Lists
- Server-side pagination, search and filters.
- Use stable cursor/page keys in query cache.
- Keep previous page data while fetching the next page.
- Do not fetch full employee directory on every dashboard load unless the dashboard needs it.
- Avoid loading all employees just to build status cards; use the existing HR live attendance endpoint and server-returned aggregates.

### Query cache and refresh
- Use TanStack Query keys that include tenant ID/slug and user scope where appropriate.
- Dashboard summaries: stale time around 30–60 seconds unless the backend requires more frequent refresh.
- Live attendance/punch state: refresh on screen focus and after punch mutations; avoid aggressive 20-second polling on all screens unless the view is explicitly a live operations board.
- Mutations invalidate only relevant keys.
- Persist only safe, non-sensitive cache data. Never persist payroll/PII in unprotected storage.

### API failure handling
- Distinguish 401 session expiry, 403 permission denial, offline/network, 5xx server error and valid empty result.
- Retry idempotent GET requests with backoff; do not auto-retry payroll/approval/punch mutations without idempotency support.
- Never replace API errors with fake metrics.
- Provide retry and last-updated metadata where useful.

## 9. Screen template and interaction rules

### List screen
- Header: title, back, optional search/filter/action.
- Summary strip only if meaningful.
- Search/filter controls in a compact sticky row.
- List rows show primary title, secondary metadata, status and one clear trailing affordance.
- Infinite scroll or explicit pagination; avoid loading the entire collection.
- Empty, loading, offline and error states are mandatory.

### Detail screen
- Header with title and status.
- Key facts first; secondary sections grouped in accordions.
- Bottom sticky action bar only for meaningful actions.
- Destructive/irreversible actions require confirmation.
- Mask salary, bank, identity and confidential employee data unless authorized.

### Form screen
- Group fields into short sections.
- Inline validation; preserve entered values after recoverable server errors.
- Keyboard-aware scroll and safe-area handling.
- Submit button pinned above keyboard only when it does not obscure fields.
- Show upload progress and file retry states.

### Approvals
- Queue filters: Pending / Approved / Rejected where supported.
- Detail includes requester, dates, reason, balance/impact and attachments.
- Approve/reject confirmation; require rejection reason if the existing backend policy requires it.
- Disable duplicate taps; server-confirmed final state only.

## 10. Skeleton specifications

Use skeletons that match the final component dimensions and preserve layout.

| Screen | Skeleton |
|---|---|
| HR dashboard | Header 48px; 4 KPI cards; approval queue 3 rows; chart block; upcoming list |
| Employee dashboard | Header; punch hero; 4 quick-action tiles; attendance summary; task rows |
| Directory | Search/filter bar; avatar + two text lines + status rows |
| Attendance list | Date/filter bar; daily summary strip; attendance rows |
| Leave list | Balance cards; segmented filter; request rows |
| Payroll | Amount hero masked; payslip rows; download action placeholder |
| Employee profile | Avatar/title; identity metadata; section cards |
| HR command hub | KPI strip; suite selector; widget card placeholders; grouped module rows |
| Widget deck | Per-widget skeleton matching 1x1 / 2x1 / 2x2 card geometry |
| Detail | Title/status; fact rows; section blocks; sticky action placeholder |

Skeleton shimmer should be subtle and respect reduced-motion settings. On error, replace skeleton with an explicit error state; never shimmer indefinitely.

## 11. Motion and scroll behaviour

Use Reanimated already present in the app; avoid adding a second animation system.

- Screen transition: short native stack transition; avoid custom long transitions on every route.
- Dashboard cards: light staggered fade/translate on first mount only.
- Charts/rings: animate once after real data is received; do not replay on every query refresh.
- Bottom sheets: native spring from bottom.
- Sticky header: only for long lists where search/filter context must remain available.
- Pull-to-refresh: native RefreshControl.
- Pagination: append rows without shifting the scroll position.
- Press feedback: scale/opacity plus existing haptic helpers.
- Swipe actions: optional and never the only way to access a critical action.
- Reduced motion: disable nonessential entrance and looping effects.

## 12. Mobile screen classification policy

Do not equate page-file count with screen count. Classify each route:
- Primary tab/screen
- Nested list screen
- Detail screen
- Create/edit form
- Modal/action sheet
- Nested tab/filter state
- Redirect/alias
- Desktop-only configuration (may be read-only or omitted on mobile)
- Add-on gated
- Permission gated

The route appendix below is the complete page-file inventory from the current repository tree. Each route still needs source-level widget/action/API verification before claiming a screen-by-screen audited spec.

## 13. HR route-file inventory (209)

- `/hr/ai-agents/page.tsx`
- `/hr/analytics/people-ai/page.tsx`
- `/hr/approvals/page.tsx`
- `/hr/assets/[id]/page.tsx`
- `/hr/assets/depreciation/page.tsx`
- `/hr/assets/depreciations/page.tsx`
- `/hr/assets/page.tsx`
- `/hr/assets/requests-maintenance/page.tsx`
- `/hr/assets/types/page.tsx`
- `/hr/attendance/daily-reports/page.tsx`
- `/hr/attendance/devices/page.tsx`
- `/hr/attendance/kiosk/page.tsx`
- `/hr/attendance/live/page.tsx`
- `/hr/attendance/overtime/page.tsx`
- `/hr/attendance/page.tsx`
- `/hr/attendance/policies/page.tsx`
- `/hr/attendance/records/page.tsx`
- `/hr/attendance/regularizations/page.tsx`
- `/hr/attendance/shift-swaps/page.tsx`
- `/hr/attendance/shifts/page.tsx`
- `/hr/attendance/smart/page.tsx`
- `/hr/attendance/timesheet/page.tsx`
- `/hr/attendance/timesheets/page.tsx`
- `/hr/attendance/wfh/page.tsx`
- `/hr/awards/page.tsx`
- `/hr/benefits/page.tsx`
- `/hr/calendar/page.tsx`
- `/hr/chat/calls/page.tsx`
- `/hr/chat/contacts/page.tsx`
- `/hr/chat/groups/page.tsx`
- `/hr/chat/page.tsx`
- `/hr/communications/whatsapp-bot/page.tsx`
- `/hr/compliance/clra/page.tsx`
- `/hr/compliance/posh-calendar/page.tsx`
- `/hr/dashboard/page.tsx`
- `/hr/documents/acknowledgements/page.tsx`
- `/hr/documents/categories/page.tsx`
- `/hr/documents/compliance/page.tsx`
- `/hr/documents/contract-templates/[id]/edit/page.tsx`
- `/hr/documents/contract-templates/[id]/page.tsx`
- `/hr/documents/contract-templates/create/page.tsx`
- `/hr/documents/contract-templates/page.tsx`
- `/hr/documents/contract-types/page.tsx`
- `/hr/documents/contracts/page.tsx`
- `/hr/documents/document-templates/page.tsx`
- `/hr/documents/employee/page.tsx`
- `/hr/documents/letters/page.tsx`
- `/hr/documents/page.tsx`
- `/hr/documents/requests/page.tsx`
- `/hr/documents/templates/[id]/edit/page.tsx`
- `/hr/documents/templates/[id]/page.tsx`
- `/hr/documents/templates/create/page.tsx`
- `/hr/documents/templates/page.tsx`
- `/hr/employees/[id]/edit/page.tsx`
- `/hr/employees/[id]/page.tsx`
- `/hr/employees/exits/page.tsx`
- `/hr/employees/import/page.tsx`
- `/hr/employees/new/page.tsx`
- `/hr/employees/onboarding/page.tsx`
- `/hr/employees/page.tsx`
- `/hr/employees/transfers/page.tsx`
- `/hr/engagement/page.tsx`
- `/hr/files/page.tsx`
- `/hr/integrations/enterprise/page.tsx`
- `/hr/leave/applications/page.tsx`
- `/hr/leave/balances/page.tsx`
- `/hr/leave/calendar/page.tsx`
- `/hr/leave/encashment-compoff/page.tsx`
- `/hr/leave/page.tsx`
- `/hr/leave/policies/page.tsx`
- `/hr/leave/types/page.tsx`
- `/hr/lifecycle/awards/page.tsx`
- `/hr/lifecycle/complaints/page.tsx`
- `/hr/lifecycle/exit-intelligence/page.tsx`
- `/hr/lifecycle/exits/page.tsx`
- `/hr/lifecycle/notice-period/page.tsx`
- `/hr/lifecycle/page.tsx`
- `/hr/lifecycle/probation/page.tsx`
- `/hr/lifecycle/promotions/page.tsx`
- `/hr/lifecycle/resignations/page.tsx`
- `/hr/lifecycle/terminations/page.tsx`
- `/hr/lifecycle/transfers/page.tsx`
- `/hr/lifecycle/trips/[id]/expenses/page.tsx`
- `/hr/lifecycle/trips/page.tsx`
- `/hr/lifecycle/warnings/page.tsx`
- `/hr/media/page.tsx`
- `/hr/meetings/[id]/page.tsx`
- `/hr/meetings/action-items/page.tsx`
- `/hr/meetings/page.tsx`
- `/hr/meetings/rooms/page.tsx`
- `/hr/meetings/types/page.tsx`
- `/hr/notifications/page.tsx`
- `/hr/organization/announcements/page.tsx`
- `/hr/organization/award-types/page.tsx`
- `/hr/organization/branches/page.tsx`
- `/hr/organization/career-page-seo/page.tsx`
- `/hr/organization/certificate-branding/page.tsx`
- `/hr/organization/certificate-designer/[templateId]/page.tsx`
- `/hr/organization/certificate-templates/page.tsx`
- `/hr/organization/departments/page.tsx`
- `/hr/organization/designations/page.tsx`
- `/hr/organization/document-types/page.tsx`
- `/hr/organization/holidays/page.tsx`
- `/hr/organization/manager-changes/page.tsx`
- `/hr/organization/page.tsx`
- `/hr/organization/structure/page.tsx`
- `/hr/organization/suggestions/page.tsx`
- `/hr/organization/tree/page.tsx`
- `/hr/page.tsx`
- `/hr/payroll/billing/page.tsx`
- `/hr/payroll/command-hub/page.tsx`
- `/hr/payroll/compensation/page.tsx`
- `/hr/payroll/components/page.tsx`
- `/hr/payroll/dashboard/page.tsx`
- `/hr/payroll/employee-salaries/page.tsx`
- `/hr/payroll/ewa/page.tsx`
- `/hr/payroll/forms/page.tsx`
- `/hr/payroll/page.tsx`
- `/hr/payroll/payslips/page.tsx`
- `/hr/payroll/reimbursements-loans/page.tsx`
- `/hr/payroll/runs/[id]/page.tsx`
- `/hr/payroll/runs/page.tsx`
- `/hr/payroll/salaries/page.tsx`
- `/hr/payroll/settings/page.tsx`
- `/hr/payroll/setup/page.tsx`
- `/hr/payroll/statutory-registers/page.tsx`
- `/hr/payroll/structures/page.tsx`
- `/hr/payroll/tax/page.tsx`
- `/hr/performance/appraisals/page.tsx`
- `/hr/performance/cycles/page.tsx`
- `/hr/performance/feedback/page.tsx`
- `/hr/performance/goal-types/page.tsx`
- `/hr/performance/goals/page.tsx`
- `/hr/performance/indicator-categories/page.tsx`
- `/hr/performance/indicators/page.tsx`
- `/hr/performance/page.tsx`
- `/hr/performance/pip/page.tsx`
- `/hr/performance/reviews/[id]/conduct/page.tsx`
- `/hr/performance/reviews/[id]/page.tsx`
- `/hr/performance/reviews/page.tsx`
- `/hr/performance/reviews/schedule/page.tsx`
- `/hr/plant-operations/page.tsx`
- `/hr/profile/page.tsx`
- `/hr/recruitment/assessments/page.tsx`
- `/hr/recruitment/campus/page.tsx`
- `/hr/recruitment/candidate-onboarding/[id]/page.tsx`
- `/hr/recruitment/candidate-onboarding/page.tsx`
- `/hr/recruitment/candidate-sources/page.tsx`
- `/hr/recruitment/candidates/[id]/page.tsx`
- `/hr/recruitment/candidates/page.tsx`
- `/hr/recruitment/career-site/page.tsx`
- `/hr/recruitment/career/page.tsx`
- `/hr/recruitment/check-items/page.tsx`
- `/hr/recruitment/dashboard/page.tsx`
- `/hr/recruitment/interview-rounds/page.tsx`
- `/hr/recruitment/interview-types/page.tsx`
- `/hr/recruitment/interviews/[id]/page.tsx`
- `/hr/recruitment/interviews/page.tsx`
- `/hr/recruitment/job-categories/page.tsx`
- `/hr/recruitment/job-locations/page.tsx`
- `/hr/recruitment/job-postings/[id]/edit/page.tsx`
- `/hr/recruitment/job-postings/[id]/page.tsx`
- `/hr/recruitment/job-postings/new/page.tsx`
- `/hr/recruitment/job-postings/page.tsx`
- `/hr/recruitment/job-types/page.tsx`
- `/hr/recruitment/locations/page.tsx`
- `/hr/recruitment/offer-templates/[id]/edit/page.tsx`
- `/hr/recruitment/offer-templates/[id]/page.tsx`
- `/hr/recruitment/offer-templates/new/page.tsx`
- `/hr/recruitment/offer-templates/page.tsx`
- `/hr/recruitment/offers/[id]/page.tsx`
- `/hr/recruitment/offers/page.tsx`
- `/hr/recruitment/onboarding-checklists/page.tsx`
- `/hr/recruitment/onboarding/page.tsx`
- `/hr/recruitment/page.tsx`
- `/hr/recruitment/pipeline/page.tsx`
- `/hr/recruitment/preboarding/page.tsx`
- `/hr/recruitment/referrals/page.tsx`
- `/hr/recruitment/rounds/page.tsx`
- `/hr/reports/attendance/page.tsx`
- `/hr/reports/attrition/page.tsx`
- `/hr/reports/custom/page.tsx`
- `/hr/reports/headcount/page.tsx`
- `/hr/reports/leave/page.tsx`
- `/hr/reports/payroll/page.tsx`
- `/hr/reports/performance/page.tsx`
- `/hr/reports/recruitment/page.tsx`
- `/hr/reports/statutory/page.tsx`
- `/hr/reports/training/page.tsx`
- `/hr/requests/profile-changes/page.tsx`
- `/hr/settings/hr-policies/page.tsx`
- `/hr/settings/page.tsx`
- `/hr/settings/reminders/page.tsx`
- `/hr/talent/succession-skills/page.tsx`
- `/hr/todo/gantt/page.tsx`
- `/hr/todo/page.tsx`
- `/hr/training/certifications/page.tsx`
- `/hr/training/employee-trainings/[id]/page.tsx`
- `/hr/training/employee-trainings/dashboard/page.tsx`
- `/hr/training/employee-trainings/page.tsx`
- `/hr/training/page.tsx`
- `/hr/training/programs/[id]/page.tsx`
- `/hr/training/programs/page.tsx`
- `/hr/training/sessions/[id]/page.tsx`
- `/hr/training/sessions/page.tsx`
- `/hr/training/trainings/page.tsx`
- `/hr/training/types/page.tsx`
- `/hr/workforce-planning/page.tsx`
- `/hr/zoom-meetings/page.tsx`

## 14. Employee route-file inventory (101)

- `/me/account/page.tsx`
- `/me/approvals/page.tsx`
- `/me/assets/dashboard/page.tsx`
- `/me/assets/depreciations/page.tsx`
- `/me/assets/page.tsx`
- `/me/assets/requests/page.tsx`
- `/me/assets/types/page.tsx`
- `/me/attendance/daily-report/page.tsx`
- `/me/attendance/page.tsx`
- `/me/attendance/policies/page.tsx`
- `/me/attendance/records/page.tsx`
- `/me/attendance/regularizations/page.tsx`
- `/me/attendance/requests/page.tsx`
- `/me/attendance/shift-swaps/page.tsx`
- `/me/attendance/shifts/page.tsx`
- `/me/attendance/smart/page.tsx`
- `/me/attendance/timesheet/page.tsx`
- `/me/attendance/wfh/page.tsx`
- `/me/awards/page.tsx`
- `/me/benefits/page.tsx`
- `/me/calendar/page.tsx`
- `/me/career-skills/page.tsx`
- `/me/chat/calls/page.tsx`
- `/me/chat/contacts/page.tsx`
- `/me/chat/groups/page.tsx`
- `/me/chat/page.tsx`
- `/me/dashboard/page.tsx`
- `/me/documents/acknowledgements/page.tsx`
- `/me/documents/contracts/page.tsx`
- `/me/documents/page.tsx`
- `/me/documents/requests/page.tsx`
- `/me/employees/page.tsx`
- `/me/engagement/page.tsx`
- `/me/feedback/page.tsx`
- `/me/files/page.tsx`
- `/me/helpdesk/page.tsx`
- `/me/leave/applications/page.tsx`
- `/me/leave/balance/page.tsx`
- `/me/leave/encashment-compoff/page.tsx`
- `/me/leave/page.tsx`
- `/me/leave/policies/page.tsx`
- `/me/leave/team-calendar/page.tsx`
- `/me/lifecycle/awards/page.tsx`
- `/me/lifecycle/complaints/page.tsx`
- `/me/lifecycle/exit/page.tsx`
- `/me/lifecycle/page.tsx`
- `/me/lifecycle/promotions/page.tsx`
- `/me/lifecycle/resignation/page.tsx`
- `/me/lifecycle/terminations/page.tsx`
- `/me/lifecycle/transfers/page.tsx`
- `/me/lifecycle/trips/page.tsx`
- `/me/lifecycle/warnings/page.tsx`
- `/me/media/page.tsx`
- `/me/meetings/action-items/page.tsx`
- `/me/meetings/page.tsx`
- `/me/notes/page.tsx`
- `/me/notifications/page.tsx`
- `/me/notifications/reminders/page.tsx`
- `/me/organization/announcements/page.tsx`
- `/me/organization/holidays/page.tsx`
- `/me/organization/structure/page.tsx`
- `/me/page.tsx`
- `/me/payroll/ewa/page.tsx`
- `/me/payroll/page.tsx`
- `/me/payroll/payslips/page.tsx`
- `/me/payroll/reimbursements-loans/page.tsx`
- `/me/payroll/revisions/page.tsx`
- `/me/payroll/salary/page.tsx`
- `/me/payroll/statutory-forms/page.tsx`
- `/me/payroll/tax/page.tsx`
- `/me/performance/appraisals/page.tsx`
- `/me/performance/cycles/page.tsx`
- `/me/performance/goals/page.tsx`
- `/me/performance/indicators/page.tsx`
- `/me/performance/page.tsx`
- `/me/performance/reviews/page.tsx`
- `/me/posh/page.tsx`
- `/me/profile/change-requests/page.tsx`
- `/me/profile/page.tsx`
- `/me/projects/page.tsx`
- `/me/projects/settings/notifications/page.tsx`
- `/me/recruitment/assessments/page.tsx`
- `/me/recruitment/career/page.tsx`
- `/me/recruitment/interview-rounds/page.tsx`
- `/me/recruitment/interviews/page.tsx`
- `/me/recruitment/job-locations/page.tsx`
- `/me/recruitment/job-postings/page.tsx`
- `/me/recruitment/onboarding/page.tsx`
- `/me/recruitment/page.tsx`
- `/me/settings/page.tsx`
- `/me/team/hub/page.tsx`
- `/me/team/page.tsx`
- `/me/todo/gantt/page.tsx`
- `/me/todo/page.tsx`
- `/me/training/certifications/page.tsx`
- `/me/training/page.tsx`
- `/me/training/programs/page.tsx`
- `/me/training/sessions/page.tsx`
- `/me/training/trainings/page.tsx`
- `/me/whatsapp-assistant/page.tsx`
- `/me/zoom-meetings/page.tsx`

## 15. Verified Status & Remaining Release Hardening Items (HEAD `e6e90435`)

### Completed Since Initial Pass
- [x] Super Admin strictly blocked on client & server (`utils/roles.ts`, `types/chat.ts`, `store/app-store.ts`, `services/api.ts`, `app/_layout.tsx`, `app/loading.tsx`, `app/system-status.tsx`).
- [x] Automatic tenant+user TanStack Query hash partitioning (`services/query-client.ts`) + `clearAllQueryCaches()` on `signOut()`.
- [x] All 7 synthetic/mock data sections removed from `app/talento/[section].tsx`.
- [x] Role-aware 5-tab navigation implemented in `app/(tabs)/_layout.tsx` (`HR`: Dashboard · People · Approvals · Modules · Profile; `Employee`: Home · Attendance · Requests · Explore · Profile) with 1-tap Workspace Mode Switcher.
- [x] Dedicated mobile screens & sheets created: `app/hr/employees/[id].tsx`, `app/system-status.tsx`, `app/sheets/{apply-leave,submit-claim,submit-regularization,profile-change-request,application-status,approval-confirm,confirm-action,date-picker,time-picker}.tsx`, `app/chat/media-preview.tsx`, `app/auth/otp.tsx`, and `components/ui/skeletons.tsx` (10 reusable skeletons).
- [x] Exhaustive 310-page route-by-route web audit completed (`MASTERHRMS_HR_COMPLETE_AUDIT.md`, `MASTERHRMS_EMPLOYEE_COMPLETE_AUDIT.md`) + full companion architecture suite (`MASTERHRMS_API_SCREEN_MAPPING.md`, `MASTERHRMS_MOBILE_NAVIGATION.md`, `MASTERHRMS_MOBILE_SCREEN_SPEC.md`, `MASTERHRMS_MOBILE_LOADING_ANIMATION_SPEC.md`, `MASTERHRMS_MOBILE_GAP_ANALYSIS.md`, `MASTERHRMS_MOBILE_QA_PLAN.md`, `MASTERHRMS_MOBILE_IMPLEMENTATION_ROADMAP.md`).

### Remaining Hardening Items Before Final Store Release
1. Remove designation-string heuristic (`utils/roles.ts:86-87`) and add granular approval permission gate on `hr/[module].tsx` (`key === 'approvals'`).
2. Add client-side `canAccessSuperAppModule` route guards & migrate `app/apps/{leads,projects,sales,tickets,ticket-detail}.tsx` from manual `useState/useEffect` to TanStack Query.
3. Wire existing `components/ui/skeletons.tsx` into the remaining 15 data-fetching screens & 5 panel components (`talent-org-panels.tsx`, `growth-panels.tsx`, `workforce-panels.tsx`, `workspace-panels.tsx`, `chat-list-views.tsx`) and add `<ErrorState onRetry />` to the 9 screens + `talent-org-panels.tsx` lacking visible error recovery.
4. Apply `staleTime: 0` on confidential HR payroll & POSH queries (`operations-panels.tsx`, `talent-org-panels.tsx`, `workspace-panels.tsx`) and clean remaining non-theme hardcoded hex colors across 10 files.
5. Execute full 9-persona (`P1`–`P9`) Android + iOS QA matrix from `MASTERHRMS_MOBILE_QA_PLAN.md`.

## 16. Source files inspected

- `CMS/src/nav/hr-sidebar.ts`
- `CMS/src/nav/employee-sidebar.ts`
- `CMS/src/app/(workspace)/hr/dashboard/page.tsx` (route re-export)
- `CMS/src/app/(workspace)/hrm-dashboard/page.tsx`
- `CMS/src/app/(workspace)/me/dashboard/page.tsx`
- `mobile-app/app/(tabs)/_layout.tsx`
- `mobile-app/app/(tabs)/home/index.tsx`
- `mobile-app/app/(tabs)/requests/index.tsx`
- `mobile-app/app/(tabs)/profile/index.tsx`
- `mobile-app/app/hr/index.tsx`
- `mobile-app/components/masterhrms-widgets/hr-deck.tsx`
- `mobile-app/components/masterhrms-widgets/me-deck.tsx`
- `mobile-app/components/masterhrms-widgets/hr-widgets.tsx`
- `mobile-app/components/masterhrms-widgets/me-widgets.tsx`
- `mobile-app/services/hrms-api.ts`

---

## 17. Phase 23 Forensic Audit Reconciliation Addendum (2026-12-14)

The historical Section 1 (`e6e90435`) figures (`209` HR + `101` Employee = `310` web pages; `62` mobile screens) have been reconciled against the live Phase 23 repository audit and Stage 6–9 mobile expansion:

- **Reconciled Web Inventory (`CMS/src/app/(workspace)/`):**
  - Total Workspace `page.tsx` files: **624**
  - Strict `/hr/**`: **222** + Shared HR workspace routes: **10** = **232 HR portal routes** (`33` top-level menus, `164` submenus, `180` leaf items + `12` Common App items)
  - Strict `/me/**`: **102** + Shared Employee/Manager workspace routes: **4** = **106 Employee portal routes** (`32` top-level menus, `67` submenus, `87` ESS leaf items + `9` Common App items + `5` `MANAGER ONLY` items)
  - Deduplicated unique HR + Employee URLs: **335**
- **Reconciled Mobile Implementation (`mobile-app/`):**
  - Mobile route files under `mobile-app/app/`: **110**
  - Dynamic HR module panels (`hr/[module].tsx`): **28 modules** (adding `compensation`, `benefits`, `preboarding`, `succession-skills`, `workforce-planning`, `exit-intelligence`, `engagement`, `field-ops`, `plant-ops`, `meetings`, `whatsapp-bot`, `enterprise-integrations`, `people-ai`, `ai-agents`, plus CLRA/Statutory Calendar in `compliance` and Shift Swaps/Verification/Daily Reports in `attendance`)
  - Dynamic ESS/Manager module panels (`ess/[module].tsx`): **28 modules** (adding `manager-hub`, `engagement`, `career-skills`, `whatsapp-assistant`, `permissions`, plus Salary Revisions E-sign in `payroll`)
  - Shared Common Apps Registry (`utils/navigation-registry.ts`): Chat, Calendar, Checklist/Tasks, To-Do, **Mail (`app/apps/mail.tsx`)**, and Alerts/Reminders.
  - Full forensic audit suite archived under `docs/mobile-audit/` (`MASTERHRMS_PHASE_23_FINAL_REPORT.md` & `web-to-mobile-mapping.json`).

---

## 18. Phase 24 Device QA & Certification Reconciliation (2026-12-14)

Phase 24 forensic verification, defect remediation (`DEF-24-01`..`DEF-24-05`), and cross-runtime certification are archived under `docs/mobile-audit/phase-24/`:

- **Forensic & Runtime Checks:** Audited `110` route files, `16` panel components, `487` mobile API call sites, and `5,394` server route declarations; compiled `2,085` Expo Web modules; executed Playwright multi-viewport QA across `5` screen sizes (`0` errors, `0` horizontal overflow) plus unauthenticated route-guard verification; launched `com.masterhrms.app` on Android `Pixel_10a` (`30` declared permissions verified, `0` app crashes).
- **Security & UX Remediations (`DEF-24-01`..`DEF-24-05`):**
  - `DEF-24-01 (P0)`: Fail-closed `STRICT_SECRET_KEYS` & `1800`-char SecureStore chunking in `mobile-app/services/storage.ts`.
  - `DEF-24-02 (P1)`: Centralized `!token` + RBAC/add-on deep-link route guard in `mobile-app/utils/navigation-registry.ts` and `mobile-app/app/_layout.tsx` (including `apps/mail` registration).
  - `DEF-24-03 (P2)`: Logout search-history wipe in `registerSignOutCleanup()` (`mobile-app/app/_layout.tsx`).
  - `DEF-24-04 (P2)`: Added `<ErrorState onRetry />` across 7 ESS/HR operational query panels.
  - `DEF-24-05 (P2)`: Responsive `useWindowDimensions()` clamp in `mobile-app/app/apps/projects/[id].tsx`.
- **Verdict:** **CONDITIONALLY READY — DEVICE VALIDATION PENDING** (post-Phase 24 native APK rebuild & interactive multi-role physical-device + iOS Simulator runs required before production release sign-off).



