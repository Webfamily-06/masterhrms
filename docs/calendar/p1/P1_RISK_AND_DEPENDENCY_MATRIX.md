# MasterHRMS Calendar Module — P1 Risk & Dependency Matrix

**Date:** 2026-12-16  
**Scope:** Implementation Risks, Cross-Module Dependencies, External Constraints, Blockers & Mitigations

---

## 1. Risk Register & Mitigations

| Risk ID | Category | Severity | Description | Mitigation Strategy |
|---|---|---|---|---|
| **RISK-P1-01** | **Backward Compatibility** | **High** | Changing `/api/calendar/events` vs `/api/{hr,me}/calendar/events` envelopes or dropping endpoints would break existing CMS, Mobile, or external API callers. | Keep all 3 routes live with their exact existing top-level JSON envelopes (`{ success, data }` vs `[...]`). Apply normalization/deduplication internally via `calendar-feed-helpers.ts` and make `?includeDomains=` strictly additive. |
| **RISK-P1-02** | **Historical All-Day & `@db.Date` Shift** | **High** | Converting every UTC `00:00:00.000Z` date to browser local TZ shifts `@db.Date` Holidays, Birthdays, and Anniversaries backwards by 1 day in UTC-negative regions (`America/*`). | Explicitly preserve UTC calendar date (`YYYY-MM-DD`) for `@db.Date`-backed projections (`Holiday`, Birthdays, Anniversaries, Leave dates) while formatting timed `CalendarEvent` instances in target display/event IANA timezone. Zero historical DB timestamps modified. |
| **RISK-P1-03** | **P0 Security & Privacy Regression** | **Critical** | Unifying `GET /api/calendar/events`, `GET /api/calendar/events/:id`, and `hrCollaborationRouter` could accidentally re-expose `visibility: "private"` events, personal `WorkspaceTodo` items, cross-tenant shares, or conferencing secrets. | All route/service authorization MUST delegate to `calendar-auth.ts` (`resolveCalendarActor`, `canUserAccessCalendarEvent`, `canUserMutateCalendarEvent`, `requireCalendarAdmin`). Keep `calendar-p0.test.ts` (17/17) as a mandatory non-regression gate on every commit. |
| **RISK-P1-04** | **Web Modal Bundle & Form Complexity** | **Medium** | `CMS/src/components/calendar/unified-calendar-app.tsx` is already `3,716` lines. Adding Year view, Week timeline, Popover overflow, Edit recurrence/shares, and AlertDialog inline increases regression/merge risk. | Extract cohesive subcomponents during Stage D (`calendar-grid-views.tsx`, `calendar-event-modal.tsx`, `calendar-detail-modal.tsx`) alongside shared `calendar-timezone.ts` and `calendar-query-utils.ts`. |
| **RISK-P1-05** | **Recurring Reminder Explosion / Performance** | **Medium** | Materializing infinite recurring reminders inside Postgres would bloat `calendar_event_reminders`; conversely scanning unbounded `CalendarEvent` series per 60s tick could slow Postgres. | Query only active recurring master events matching lightweight window (`startDate <= now + 30d`, `status != "cancelled"`, `reminders.some(...)`) and lazily evaluate only the **next** upcoming occurrence within the 60s–24h trigger window using idempotency key `(eventId, occurrenceIso, reminderId)`. |
| **RISK-P1-06** | **Pre-Existing Mobile Build Error (`TS1382`)** | **Low** | `mobile-app/components/hr/enterprise-addon-panels.tsx(380,64)` currently fails `npm run typecheck` (`Unexpected token` `TS1382`) from unrelated pre-P0 code, obscuring Mobile TypeScript CI signals. | Request user approval to include a 1-line JSX escaping fix in `enterprise-addon-panels.tsx:380` during Stage E so `mobile-app npm run typecheck` returns clean exit code `0` across the entire app. |
| **RISK-P1-07** | **Vercel Serverless Background Execution (`CRON_SECRET`)** | **High** | In production (`vercel.json`), `isServerless` prevents `setInterval` from running. Even after fixing `POST /api/calendar/reminders/process-due` pre-auth cron check, Vercel/external scheduler must actually call the endpoint every 1–5 minutes with `CRON_SECRET`. | Document and verify both the `ManagedSchedulerService` job (for long-lived Node containers) AND the exact Vercel Cron / external HTTP trigger config (`POST /api/calendar/reminders/process-due` + `CRON_SECRET` env var) in Stage C deployment checklist without deploying unapproved config. |
| **RISK-P1-08** | **Disk Space Constraint on Windows Dev Environment (`C:\`)** | **Medium** | Recent Vitest parallel execution encountered `ENOSPC` / `openssl.exe` CSR temp failure when `C:\` dropped below ~1.75 GB free. | Keep temporary build/test artifacts lean, run heavy checks cleanly, and alert the user if `C:\` free space drops further during Playwright/Next build verification. |

---

## 2. Dependency Matrix

| Deliverable / Fix | Depends On | Blocks |
|---|---|---|
| `server/src/lib/calendar-timezone.ts` | None | Recurrence DST fix (`CalendarRecurrenceService`), `CalendarExportService`, Booking defaults, Scheduler TZ formatting, Web/Mobile parity helpers |
| `GET /api/calendar/events` & `/hr|me/calendar/events` dedupe + `shares` enrichment (`Stage B`) | `calendar-timezone.ts` | Web attendee UUID fix (`P1-WEB-01`), Mobile `ErrorState` & `shares` detail parity |
| `GET /api/calendar/events/:id` (`Stage B`) | `calendar-auth.ts` (`P0`) + `shares` enrichment | Mobile/Web cold-start notification deep links (`P1-MOB-02`) |
| `CalendarReminderScheduler` fixes + internal cron auth (`Stage C`) | `calendar-timezone.ts`, `todos.routes.ts` (`isTrash`) | Production serverless reminder delivery (`Vercel Cron` / `ManagedSchedulerService`) |
| `CMS/src/app/book/[tenantId]/[slug]/page.tsx` | Existing `calendar.routes.ts` `/public/bookings/:tenantId/:slug` (`P0` rate-limited) | `hr/meetings/page.tsx:1460` public copy-link correction (`P1-WEB-04`) |
| Cross-module `CalendarSyncService` cleanup (`Stage B`) | Batched share queries + Socket.IO/Pusher dual emitter | Instant Web/Mobile calendar updates from CRM, Projects, Leave, Helpdesk |
| `mobile-app` Deep-link mapper (`Stage E`) | Backend role-aware `actionUrl` + canonical `masterId` (`P1-SYNC-04`) + `GET /events/:id` | Notification tap navigation for employees & HR managers |

---

## 3. Architectural Blockers / Schema Decisions Confirmed

1. **User-Level Timezone Preference:** `User` / `UserProfile` / `Employee` models in `server/prisma/schema.prisma` have **no `timezone` column** (`Tenant.timezone` and `CalendarEvent.timezone` exist).
   - **P1 Decision (Zero Schema Mutation):** Resolve display/creation timezone cleanly via `Selected UI Override / Browser/Device Intl -> Tenant.timezone -> UTC`, passing per-event `timezone` explicitly on every create/update payload. No Prisma schema migration is needed for P1. *(Adding persistent per-user roaming timezone in `UserProfile` can be evaluated optionally in P2+ if cross-device user overrides are requested.)*
2. **External Provider Add-on Boundary:** All P1 features (including Booking Pages `/book/[tenantId]/[slug]`, Video Conferencing Hub, Multi-reminders, ICS Export, Recurrence, Cross-module sync) stay **100% unlocked for all subscription tiers**, while `google-calendar`, `outlook-calendar`, and `ios-calendar` remain untouched as separate paid add-on boundaries for P2/P3.
3. **Approval Gate:** No source files, schemas, configs, or deployments will be modified until explicit user sign-off is granted for P1 execution.
