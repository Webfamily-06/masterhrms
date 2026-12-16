# MasterHRMS Calendar Module — Repository Discovery Report

**Audit Date:** 2026-12-16  
**Scope:** Read-only repository-wide forensic inventory across `CMS/`, `server/`, `server/prisma/`, `mobile-app/`, and `docs/`.  
**Governance:** Zero files modified in application code, Prisma schema, migrations, or deployments. Any runtime/endpoint detail outside directly inspected files is explicitly labeled `UNVERIFIED`.

---

## 1. Executive File Count Summary

| Layer | File Group | Verified Count |
|---|---|---|
| **CMS (Web Frontend)** | Core Workspace Calendar pages, components, navigation, hooks/lib, real-time, and OAuth callbacks (plus domain calendars, meetings, & unused legacy assets) | **30** TypeScript/TSX files + **2** legacy public JS asset files (`32` total; `22` primary Workspace Calendar / external provider / meetings UI & routing files + `8` navigation/cross-module/domain files + `2` unused public FullCalendar JS bundles) |
| **Mobile App (`mobile-app/`)** | Calendar screens, modal sheets, utilities, API client, navigation, and Meetings parity panels | **7** files (`4` primary Calendar screen/sheet/util files + `3` API/navigation/parity host files) |
| **Server (`server/`)** | Express routes, services, background scheduler, ecosystem sync, seed/catalog, RBAC, and test files | **25** backend files (`11` core Calendar/Booking/Conferencing/Sync/Export/Reminder files + `7` Meeting/Collaboration/External Gateway/OAuth routes & services + `7` Catalog/Permissions/Entitlement/Mail/Test files) |
| **Prisma & Migrations** | Schema + SQL migration + legacy snapshot checks | `server/prisma/schema.prisma` (`13` models inspected: `4` primary Calendar + `7` Meeting/Zoom + `2` Domain Calendars) + `migrations/` audit |
| **Docs (`docs/`)** | Existing Calendar-specific vs tangential Mail-linked docs | **0** dedicated Calendar docs (**7** `docs/MAIL_*.md` files reference Calendar `.ics`/event bridges tangentially) |

---

## 2. Frontend File Inventory (`CMS/`)

### A. Primary Workspace Calendar App Router Pages & Callback Routes
| File Path | Export / Role | Dependency Relationship |
|---|---|---|
| `CMS/src/app/(workspace)/calendar/page.tsx:1-7` | `WorkspaceCalendarPage` | Renders `<UnifiedCalendarApp mode="canonical" title="Workspace Calendar" />` |
| `CMS/src/app/(workspace)/tenant/calendar/page.tsx:1-7` | `TenantCalendarPage` | Renders `<UnifiedCalendarApp mode="canonical" title="Workspace Calendar" />` |
| `CMS/src/app/(workspace)/hr/calendar/page.tsx:1-7` | `HrCalendarPage` | Renders `<UnifiedCalendarApp mode="hr" title="Workspace Calendar" />` |
| `CMS/src/app/(workspace)/me/calendar/page.tsx:1-7` | `EmployeeCalendarPage` | Renders `<UnifiedCalendarApp mode="hr" title="My Schedules & Calendar" />` |
| `CMS/src/app/google-calendar/oauth/callback/route.ts:1-16` | `GET` route handler | 307 redirects Google OAuth callback to `/api/integrations/productivity/google-calendar/oauth/callback` |
| `CMS/src/app/outlook-calendar/callback/route.ts:1-16` | `GET` route handler | 307 redirects Microsoft OAuth callback to `/api/integrations/productivity/outlook-calendar/callback` |

### B. Calendar Components & Cross-Module UI Consumers
| File Path | Role & Status | Notes |
|---|---|---|
| `CMS/src/components/calendar/unified-calendar-app.tsx:1-3716` | **Core Calendar UI** (`UnifiedCalendarApp`) | Month/Week/Day/List views, Mini Calendar, Categories, Search/Filters, Create/Edit/Detail/Conflict/Recurrence/Audit modals, `.ics`/CSV export |
| `CMS/src/components/calendar/organization-member-selector.tsx:1-384` | **Attendee/Member Picker** | Fetches `/api/calendar/eligible-recipients?q=...`; supports single/multi select & `view`/`edit` permissions |
| `CMS/src/components/email/mail-utility-panel.tsx:343-353,514-570,1001-1164` | **Mail-to-Calendar Bridge** | Parses email `.ics`/invite metadata, creates events (`POST /calendar/events`), submits RSVP (`POST /calendar/events/:id/rsvp`) |
| `CMS/src/components/chat/unified-chat-app.tsx:5443-5461` | **Chat Schedule Meeting** | Posts to `/api/calendar/events`; invalidates `["calendar", "events"]` (mismatch with `["calendar-events"]`) |
| `CMS/src/components/projects-addon/views/tasks-calendar-view.tsx:1-195` | **Project Tasks Calendar** | Renders project tasks in a standalone monthly grid (not connected to `UnifiedCalendarApp`) |
| `CMS/src/app/(workspace)/hr/organization/holidays/page.tsx:118-140,259,390-433,823-833` | **Holidays Manager** | Builds client `.ics` / Google template URLs for holidays; invalidates `["calendar-events"]` |
| `CMS/src/app/(workspace)/hr/leave/applications/page.tsx:441-482` | **Leave Applications** | Invalidates `["calendar-events"]` and `["hr-calendar-composite-events"]` on leave approval/rejection |
| `CMS/src/components/todo/unified-todo-app.tsx:951-989` | **Tasks & To-Do** | Invalidates `["calendar-events"]` and `["hr-calendar-composite-events"]` on due-date mutations |
| `CMS/src/lib/socket.ts:769-829` | **Real-Time Pusher Bridge** | Listens on `private-user-${userId}` for `calendar:reminder-due`, `event-shared`, `event-updated`, `event-cancelled`, `rsvp-updated` |

### C. Navigation, Routing, Guards & Add-on Specs
| File Path | Role |
|---|---|
| `CMS/src/nav/common-apps.ts:160-191,417-420,446` | Registers `calendar` in `COMMON_APPS_REGISTRY` (`/tenant/calendar`, `/hr/calendar`, `/me/calendar`) & `evaluateCommonAppRouteAccess` |
| `CMS/src/components/navigation/common-apps-navigation.tsx:63-67` | Renders Common Apps sidebar links (`/calendar`, `/apps/calendar`) |
| `CMS/src/lib/routes.ts:48,61,195` | Canonical `ROUTES.tenant.calendar`, `ROUTES.hr.calendar`, `ROUTES.me.calendar` |
| `CMS/src/lib/auth-navigation.ts:121-122` | Maps legacy `/apps/calendar` by role to portal calendar route |
| `CMS/src/lib/breadcrumb-registry.ts:259-261,315` | Breadcrumb labels for `/calendar`, `/hr/calendar`, `/apps/calendar`, `/me/calendar` |
| `CMS/src/lib/navigation-registry.ts:56-64,1292-1300` | Registers `hr-calendar` & `me-calendar` |
| `CMS/src/components/layout/WorkspaceShell.tsx:161,658` | Quick search command `"My Calendar"` (`/me/calendar`) and employee route prefix allowlist (`"/calendar"`) |
| `CMS/src/lib/addon-navigation.ts:178-187,1474-1487` | Suite alias map for `calendar-bookings-conferencing-suite`; `ext-meeting-hub` -> `/hr/meetings` |
| `CMS/src/components/integrations/integration-provider-specs.tsx:14-15,350-417,757-780` | External provider UI specs for `google-calendar` & `outlook-calendar` |
| `CMS/src/components/integrations/productivity-oauth-settings.tsx` | Tenant One-Click OAuth & Service Account configuration workbench |
| `CMS/src/components/super/integrations/PlatformIntegrationsStudio.tsx` & `PlatformProductivityOAuthPanel.tsx` | Super Admin platform OAuth configuration cards for `prod-google-calendar` & `prod-outlook-calendar` |

### D. Separate Domain Calendars & Meetings Pages
| File Path | Domain | Relation to Workspace Calendar |
|---|---|---|
| `CMS/src/app/(workspace)/me/leave/team-calendar/page.tsx:1-208` | Team Leave Schedule | Separate leave-only list (`GET /api/v1/me/leave/team-calendar`) |
| `CMS/src/app/(workspace)/hr/payroll/calendar/page.tsx:1-713` | Paydesk Pay Calendar | Separate payroll run schedule (`GET/POST /api/paydesk/calendars`) |
| `CMS/src/app/(workspace)/hr/compliance/posh-calendar/page.tsx:1-397` | India Statutory & POSH Calendar | Separate compliance filing calendar (`StatutoryCalendarTask`) |
| `CMS/src/app/(workspace)/hr/meetings/page.tsx:1-2949`, `me/meetings/page.tsx`, `[id]/page.tsx`, `action-items/page.tsx`, `rooms/page.tsx`, `types/page.tsx` | HR/Employee Meetings, Booking Pages & 6-Provider Conferencing | Booking/Conferencing calls `/api/calendar/bookings/*` & `/api/calendar/conferencing/*`; Meetings live in separate `Meeting` tables |
| `CMS/src/app/(workspace)/hr/zoom-meetings/page.tsx`, `me/zoom-meetings/page.tsx`, `customer/zoom-meetings/page.tsx` | Zoom Meetings Hub | Separate `ZoomMeeting` entity; not shown on Workspace Calendar |

### E. Unused, Empty, or Duplicate Frontend Artifacts
| Artifact | Location | Finding |
|---|---|---|
| `ClassicCalendarApp` | `CMS/src/components/apps/calendar/classic-calendar-app.tsx:1-12` | **Unused duplicate** (0 imports across `CMS/src/`). Wraps `<UnifiedCalendarApp mode="apps" title="Applications Calendar" />`. |
| shadcn `Calendar` (`DayPicker`) | `CMS/src/components/ui/calendar.tsx:1-177` | **Unused UI primitive** (0 imports across `CMS/src/`). |
| Empty `/apps/calendar` folder | `CMS/src/app/(workspace)/apps/calendar/` | Empty directory; `CMS/next.config.ts:198` permanently redirects `/apps/calendar` -> `/calendar` (and `:149` redirects `/hr/leave/calendar` -> `/hr/calendar`). |
| FullCalendar static template JS | `CMS/public/assets/js/calendar-data.js`, `CMS/public/ui-assets/js/calendar-data.js`, `CMS/public/**/libs/@fullcalendar/*` | Legacy HTML template artifacts containing mock static events (`Team Hall YT`, etc.), unused by Next.js App Router. |

---

## 3. Mobile App Inventory (`mobile-app/`)

| File Path | Role | Notes |
|---|---|---|
| `mobile-app/app/apps/calendar.tsx:1-1378` | `CalendarAppScreen` | `Day | Month | Year | All` views, horizontal day strip, search, category filter chips, event cards |
| `mobile-app/app/sheets/calendar-event-detail.tsx:1-574` | `CalendarEventDetailSheet` | Event details, attendee RSVP (`Accept/Maybe/Decline`), Google Calendar web template URL, inline cancel & delete confirm |
| `mobile-app/app/sheets/calendar-event-form.tsx:1-1095` | `CalendarEventFormSheet` | Create/Edit event modal sheet (date/time pickers, `allDay`, rooms, visibility, recurrence, single reminder, member selector, conflict override) |
| `mobile-app/utils/calendar.ts:1-284` | Mobile Calendar utilities | Month grid builder, RRULE generator, category palette mapper, event deduplicator/merger, in-memory `selectedCalendarEventCache` |
| `mobile-app/services/hrms-api.ts:600-696,982-1090,3496-3520` | API client methods & types | Calendar event/category/room/recipient/share/RSVP/cancel/delete methods; `createCalendarCategory`, `shareCalendarEvent`, `revokeCalendarShare` are defined but unused in UI. Also `getMyMeetings()` (`L3500`) hits `/api/hr/meetings` instead of `/api/v1/me/meetings` (`403` defect for ESS users). |
| `mobile-app/utils/navigation-registry.ts:84-93` & `mobile-app/app/(tabs)/apps/index.tsx:112-130` | App Launcher registration | Registers `calendar` (`/apps/calendar`) for `hr`, `me`, `manager`, `shared`. |
| `mobile-app/app/hr/payroll/calendar.tsx` | `PayCalendarScreen` | Separate Paydesk Pay Calendar screen. |
| `mobile-app/components/ess/ess-parity-panels.tsx:151`, `components/hr/enterprise-addon-panels.tsx:19` | Meeting Panels | Separate Meetings panels (calls `/hr-meetings`, not workspace calendar). |

---

## 4. Backend File Inventory (`server/` & `server/prisma/`)

> Note: `server/src/routes/` has **no** central `index.ts`; routers are mounted in `server/src/index.ts` and `server/src/routes/platform-foundation.routes.ts`.

### A. Primary Calendar, Booking, Export & Sync Files
| File Path | Symbol(s) | Responsibility |
|---|---|---|
| `server/src/index.ts:942,950-951,989,1005-1006,1045-1046,1059-1060,1298` | App entry | Mounts `/api/calendar`, `/api/integrations/productivity`, callbacks, meetings, `platformFoundationRouter`, and starts `CalendarReminderScheduler` |
| `server/src/routes/calendar.routes.ts:1-3269` | `calendarRouter` | Public bookings (`L57-105`), core CRUD/events/categories/recipients/shares/RSVP/rooms/conflicts/recurrence/audit/exports (`L118-3105`), reminder trigger (`L3115`), Google stubs (`L3127-3133`), booking types/appointments & 6-provider video hub (`L3140-3268`) |
| `server/src/services/calendar.service.ts:1-845` | `CalendarService` | Composite HR/ME calendar aggregator (`10` sources) + simplified create/delete (`POST/DELETE /hr|me/calendar/events`) |
| `server/src/services/calendar-audit.service.ts:1-99` | `CalendarAuditService` | Writes/reads `AuditLog` (`entityType: "CALENDAR_EVENT"`) |
| `server/src/services/calendar-conflict.service.ts:1-185` | `CalendarConflictService` | Checks `CalendarEvent` & `Meeting` overlaps across room, organizer, and shared recipients |
| `server/src/services/calendar-export.service.ts:1-216` | `CalendarExportService` | RFC 5545 `.ics` feed/single-event generator + Google Calendar CSV exporter |
| `server/src/services/calendar-recurrence.service.ts:1-398` | `CalendarRecurrenceService` | RFC 5545 RRULE parser, serializer, previewer, and occurrence expander (with exception merging) |
| `server/src/services/calendar-reminder.scheduler.ts:1-683` | `CalendarReminderScheduler` | 60s `setInterval` background worker dispatching `in_app`, `email`, and Pusher `calendar:reminder` alerts |
| `server/src/services/booking-conferencing.service.ts:1-2014` | `BookingConferencingService` | Booking types, availability slot solver, public appointment store (`Setting`), Vault-encrypted conferencing configs, deterministic room URL + `.ics` synthesis |
| `server/src/services/ecosystem/calendar-sync.service.ts:1-172` | `CalendarSyncService` | Cross-module projection helper (`upsertLinkedCalendarEvent`, `deleteLinkedCalendarEvent`) used by Projects, Leave, CRM, and Helpdesk |
| `server/scripts/migrate-calendar-metadata.cjs:1-145` | One-off migration script | Backfills legacy `<!--META:...-->` description blobs into relational `CalendarEventShare` / `CalendarEventReminder` tables |

### B. Meetings, Collaboration & External Integration Files
| File Path | Symbol(s) | Responsibility |
|---|---|---|
| `server/src/routes/platform-foundation.routes.ts:42,87-98` | `platformFoundationRouter` | Mounts `/hr` (`hrCollaborationRouter`), `/me` (`meCollaborationRouter`), `/hr/meetings`, `/me/meetings`, `/hr/zoom-meetings` |
| `server/src/routes/hr-collaboration.routes.ts` | `hrCollaborationRouter` | `GET/POST/DELETE /api[/v1]/hr/calendar/events` (composite HR calendar view) |
| `server/src/routes/me-collaboration.routes.ts` | `meCollaborationRouter` | `GET/POST/DELETE /api[/v1]/me/calendar/events` (composite employee calendar view) |
| `server/src/routes/hr-meetings.routes.ts`, `me-meetings.routes.ts`, `hr-zoom-meetings.routes.ts`, `server/src/services/meeting.service.ts` | Meeting & Zoom subsystems | Distinct `Meeting` / `ZoomMeeting` CRUD, rooms, types, minutes, action items, Socket.IO `meeting:upcoming:sync` |
| `server/src/routes/tenant-productivity-oauth.routes.ts` | `tenantProductivityOAuthRouter` | OAuth 2.0 + Service Account auth for `google-calendar` and `outlook-calendar` (no event sync endpoints yet) |
| `server/src/routes/external-gateways.routes.ts`, `server/src/services/external-gateways.service.ts` | `ExternalGatewaysService` | On-demand gateway dispatch (`createGoogleCalendarEvent` / `createOutlookCalendarEvent`) |
| `server/src/services/email/mail-rules-and-search.service.ts:150-413`, `user-email-accounts.routes.ts:1753`, `user-email-features.routes.ts:532,588,851` | `detectCalendarInviteInEmail`, `UserEmailEntityLink` | Detects `.ics` / `VEVENT` / meeting URLs in Mail and stores `calendar_event` entity links |

### C. Catalog, Permissions, Entitlements & Tests
- `server/src/seeds/canonical-133-addons.seed.ts` (`ADDON-020` `google-meet`, `ADDON-021` `google-workspace`, `ADDON-026` `google-calendar`, `ADDON-027` `outlook-calendar`, `ADDON-113` `meeting-hub`, `ADDON-120` `internal-reminders`)
- `server/src/services/unified-catalog.service.ts` (`suite_13_calendar_bookings` = `calendar-bookings-conferencing-suite`)
- `server/src/config/commerce-pricing.config.ts`
- `server/src/routes/addons.routes.ts`, `server/src/routes/super.routes.ts`, `server/src/middleware/entitlements.ts`
- `server/src/lib/hrm-permissions-catalog.ts` (`hrm.events.*`, `hrm.meetings.*` — **no `hrm.calendar.*`**)
- `server/src/tests/mail-module-features.test.ts` (**only** test file covering calendar `.ics` invite detection `L56-76, 223-254`; **0 tests** exist for `calendar.routes.ts` or any calendar service).

---

## 5. Existing Calendar Documentation (`docs/`)

`docs/` currently contains **12** files, all focused on Mail (`docs/MAIL_*.md`). **Zero dedicated Calendar architecture, audit, or API docs exist prior to this audit.**  
Seven Mail documents reference Calendar tangentially where Mail converts/links to calendar events or parses `.ics` invites:
- `docs/MAIL_ECOSYSTEM_INTEGRATION_AUDIT.md`, `docs/MAIL_ECOSYSTEM_INTEGRATION_RESULTS.md`, `docs/MAIL_ECOSYSTEM_INTEGRATION_TEST_CASES.md`, `docs/MAIL_MODULE_COMPLETE_AUDIT.md`, `docs/MAIL_MODULE_IMPLEMENTATION_REPORT.md`, `docs/MAIL_MODULE_RELEASE_READINESS.md`, `docs/MAIL_MODULE_TEST_CASES.md`, `docs/MAIL_MODULE_TEST_EXECUTION_RESULTS.md`.
