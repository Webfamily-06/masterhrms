# MasterHRMS Calendar Module — UI/UX Forensic Audit

**Audit Date:** 2026-12-16  
**Scope:** Inspected every rendered Calendar page, component, modal, form, and utility in `CMS/src/` and `mobile-app/`. Screenshots were not captured because this is a static forensic code audit (`UNVERIFIED` visual layout rendering at live runtime beyond code inspection).

---

## 1. Audited Routes & Entry Points

### Web (`CMS`)
| Portal / Path | Component Rendered | Portal Shell Behavior |
|---|---|---|
| `/calendar` (`CMS/src/app/(workspace)/calendar/page.tsx`) | `<UnifiedCalendarApp mode="canonical" title="Workspace Calendar" />` | Unified workspace calendar route |
| `/tenant/calendar` (`CMS/src/app/(workspace)/tenant/calendar/page.tsx`) | `<UnifiedCalendarApp mode="canonical" title="Workspace Calendar" />` | Tenant Admin portal sidebar entry |
| `/hr/calendar` (`CMS/src/app/(workspace)/hr/calendar/page.tsx`) | `<UnifiedCalendarApp mode="hr" title="Workspace Calendar" />` | HR portal sidebar entry (`mode` prop unused internally) |
| `/me/calendar` (`CMS/src/app/(workspace)/me/calendar/page.tsx`) | `<UnifiedCalendarApp mode="hr" title="My Schedules & Calendar" />` | Employee portal entry (`isEmployeePath` inferred via `pathname.startsWith("/me")` at `line 764`) |
| `/apps/calendar` (`CMS/next.config.ts:198`) | Permanent HTTP redirect -> `/calendar` | Folder `CMS/src/app/(workspace)/apps/calendar/` is empty |
| `/hr/leave/calendar` (`CMS/next.config.ts:149`) | Permanent HTTP redirect -> `/hr/calendar` | Legacy route redirect |

### Separate Domain Calendars (Outside `UnifiedCalendarApp`)
- `/me/leave/team-calendar` (`CMS/src/app/(workspace)/me/leave/team-calendar/page.tsx`): Table/list of team leave dates & holiday pills.
- `/hr/payroll/calendar` (`CMS/src/app/(workspace)/hr/payroll/calendar/page.tsx`) & Mobile `/hr/payroll/calendar` (`mobile-app/app/hr/payroll/calendar.tsx`): Paydesk payroll cycle generator.
- `/hr/compliance/posh-calendar` (`CMS/src/app/(workspace)/hr/compliance/posh-calendar/page.tsx`): India statutory compliance filing calendar + POSH ICC overview.
- `/hr/meetings`, `/me/meetings`, `/hr/zoom-meetings` (`CMS/src/app/(workspace)/hr/meetings/page.tsx`): Full Meetings hub, public Booking Pages (`/calendar/bookings/*`), and 6-provider Video Conferencing (`/calendar/conferencing/*`).
- Project Tasks Calendar (`CMS/src/components/projects-addon/views/tasks-calendar-view.tsx`): Project-tasks-only monthly view inside Projects module.

### Mobile (`mobile-app`)
- `/apps/calendar` (`mobile-app/app/apps/calendar.tsx`) — Primary Mobile Workspace Calendar screen (`Day`, `Month`, `Year`, `All`).
- `/sheets/calendar-event-form` (`mobile-app/app/sheets/calendar-event-form.tsx`) — Native modal sheet for creating/editing events.
- `/sheets/calendar-event-detail` (`mobile-app/app/sheets/calendar-event-detail.tsx`) — Native modal sheet for viewing event details, RSVP, Google Calendar template redirect, cancel, and delete.

---

## 2. Main Calendar Interface Forensic Breakdown

### Web (`CMS/src/components/calendar/unified-calendar-app.tsx:1-3716`)
- **Left Sidebar (`lg:flex w-64`, `line 1765`) & Mobile Drawer (`Sheet side="left"`, `lines 1842-1909`)**:
  - `"Create New Event"` primary button (`lines 1775, 1852`).
  - Interactive Mini Month Picker (`lines 1552-1611`) allowing direct day selection & month stepping.
  - `"Upcoming Events"` feed (`lines 1614-1676`): displays max `6` non-cancelled events from `currentDate - 1d`.
  - `"Categories"` filter checkboxes (`lines 1679-1727`) + `+` Create Category modal trigger.
  - Bottom utility bar (`lines 1731-1758`): Refresh (with spinner), Export CSV quick action, Calendar Info button (`BookOpen` icon).
- **Navigation Toolbar & Views (`lines 1791-2380`)**:
  - **`Today`, `Prev`, `Next`**:
    - `Month`: +/- 1 month (`subMonths` / `addMonths`).
    - `Week`: +/- 7 days (`subWeeks` / `addWeeks`).
    - **`Day` AND `List`**: +/- 1 day (`subDays` / `addDays`) — in `List` view, shifting 1 day barely changes UI feedback since header displays `"MMMM yyyy"` and `List` lists the entire fetched window.
  - **View Switcher (`Month | Week | Day | List`)**:
    - `Month` (`lines 2033-2135`): 7-column grid showing up to 3 color pills per day + `+N more` overflow indicator; clicking empty day opens Create modal pre-filled with that date.
    - `Week` (`lines 2138-2221`): 7 equal columns listing day event cards vertically (**no hourly time-grid / time slots**).
    - `Day` (`lines 2224-2306`): Flat card list of events on `currentDate` (**no hourly timeline**).
    - `List` (`lines 2309-2380`): Chronological agenda table/list across all filtered events in the 3-month fetch window.
  - **Missing View:** No `Year` view on Web (Mobile has `Year`, Web does not). No drag-and-drop rescheduling or event duration resize on any view.
- **Search & Filters (`lines 1912-2028`)**:
  - Search input filters client-side against `title`, `description`, `location`, and `category` (`lines 842-849`).
  - `Status` filter: `all | confirmed | tentative | cancelled`.
  - `Source` filter: `all | calendar | birthday | anniversary | interview | onboarding | leave | holiday | training` (**missing `"todo"` option**, even though Todos render with `sourceDomain: "todo"`).
  - `Clear` reset button & `Export` dropdown (`iCalendar (.ics)`, `Google Calendar (.csv)`, `Full Agenda Report (.csv)`).

### Mobile (`mobile-app/app/apps/calendar.tsx`)
- **Views (`Day | Month | Year | All`)**:
  - `Day`: Horizontal scrollable day-pill strip + day event cards.
  - `Month`: Interactive grid with category dots + selected day list below.
  - `Year`: 12-month mini grid with heatmap density bars & dots (`lines 410-580`).
  - `All`: Upcoming events first, then previous events, paginated 30 items per batch.
- **Controls**: Search input (`lines 886-913`), category filter chips (`lines 916-950`, hides chips with `0` events), `+` FAB / header button launching `/sheets/calendar-event-form`.

---

## 3. Complete Event Lifecycle Verification (EXISTS vs MISSING)

| Feature / Lifecycle Step | Web (`CMS`) Status | Mobile (`mobile-app`) Status |
|---|---|---|
| **Create Event** | **EXISTS** (`Create New Calendar Event` modal, `lines 2453-2797`) | **EXISTS** (`calendar-event-form.tsx:208-355`) |
| **View Event Details** | **EXISTS** (Event Details modal `lines 2800-3498`; specialized Todo card & Birthday card) | **EXISTS** (`calendar-event-detail.tsx`; relies on in-memory cache `selectedCalendarEventCache`, fails with empty state on cold deep-link without refetch-by-ID) |
| **Edit Event** | **PARTIAL** — edits title, date, times, category, location, meetingLink, room, visibility, timezone, description, reminders. **MISSING**: `allDay` checkbox absent in Edit JSX (`editForm.allDay` exists in state only), cannot edit recurrence rules in Edit modal, share modifications happen outside Edit form. | **PARTIAL** — edits fields, `allDay`, and shares, **MISSING**: recurrence section hidden in edit mode (`line 679`), recurrence scope hardcoded to `'this_occurrence'` (`line 215`), multi-reminder data lost (`reminders[0]` only at `lines 138-143`). |
| **Delete Event** | **EXISTS** (`lines 3461-3475`, owner/admin gated, uses native `window.confirm`) | **EXISTS** (`calendar-event-detail.tsx:485-512`, inline Keep / Confirm Delete row) |
| **Cancel Event** | **EXISTS** (`lines 3449-3460`, prompts recurrence scope on recurring events) | **PARTIAL** (`lines 456-483` works, hardcodes `'this_occurrence'` with no series chooser) |
| **Reschedule (Drag/Drop)** | **MISSING** (must use Edit modal) | **MISSING** (must use Edit sheet) |
| **Recurring Events** | **PARTIAL** — Create supports `DAILY/WEEKLY/MONTHLY/YEARLY`, `BYDAY`, `COUNT`, `UNTIL`; scope modal on cancel/edit. **MISSING**: editing RRULE on existing event. | **PARTIAL** — Create supports `DAILY/WEEKLY/MONTHLY/YEARLY`, `BYDAY`, `Never | After N times`. **MISSING**: `Until date` UI input (`utils/calendar.ts:137` supports `untilDate` in helper, not exposed in JSX) and scope chooser on Edit/Cancel. |
| **All-Day Events** | **PARTIAL** (Create only; omitted from Edit JSX) | **EXISTS** (Create + Edit) |
| **Timezone Handling** | **BUGGY / PARTIAL** — Hardcoded default `"Asia/Kolkata"` text input (`lines 223,637,2730,3057`); month/week/day grid groups events via `e.startDate.startsWith(dayStr)` (`lines 2046,2151,2246`) comparing UTC ISO strings against local `yyyy-MM-dd`, causing **off-by-one-day rendering defects** across timezones! | **PARTIAL** — Hardcodes `timezone: 'Asia/Kolkata'` on submit (`calendar-event-form.tsx:344`), displays timezone string in detail sheet (`line 263`). |
| **Categories & Colors** | **PARTIAL** — Fetch + Create custom category works (`POST /api/calendar/categories`), but sidebar checkboxes (`activeCategories`, `lines 572-584`) only initialize 11 static keys, so saved custom DB categories do not show checkboxes on reload. | **PARTIAL** — Fetches categories in Create/Edit form, **MISSING** create category UI (`hrmsApi.createCalendarCategory` unused); filter chips on `calendar.tsx` use fixed `BASE_CATEGORY_FILTERS`. |
| **Visibility & Ownership** | **EXISTS** (`private | team | organization`, `owner | edit | view`). | **EXISTS** in form & detail; Audit Trail modal is **Web-only**. |
| **Attendees & Invitations** | **PARTIAL** — `OrganizationMemberSelector` in Create + Share management in Details. **BUG (`line 3260`)**: Invited Attendees list renders raw UUID `s.recipientId` instead of user display name/email! | **PARTIAL** — Create/Edit form supports `selectedShares` + `View Only`/`Can Edit` toggle. **MISSING** attendee list & share/revoke UI inside `calendar-event-detail.tsx`. |
| **RSVP** | **EXISTS** (`accepted | tentative | declined` buttons + attendee RSVP badge display) | **PARTIAL** (`Accept | Maybe | Decline` buttons for caller; cannot view other attendees' RSVP statuses) |
| **Reminders** | **EXISTS** (`ReminderSectionEditor`, multi-reminder, presets + custom date/time, `both | email | in_app`) | **PARTIAL** (single reminder toggle + preset `5m..1d` + channel; cannot view configured reminders in detail sheet, no multi-reminder, no custom date/time) |
| **`.ics` Export (iOS & Android Google Calendar)** | **EXISTS** — Window `.ics` (`/api/calendar/export/ics`), Per-event `.ics` (`/api/calendar/events/:id/export/ics`), Google `.csv` (`/api/calendar/export/google-csv`), client RFC-5545 fallback, and Google Calendar Web template URL (`calendar.google.com/calendar/render`). | **PARTIAL** — Google Calendar URL (`buildGoogleCalendarUrl` in detail sheet); **MISSING** `.ics` file download/share sheet (iOS native `.ics`) or `expo-calendar` integration. |
| **External Provider Sync** | **MISSING** in `UnifiedCalendarApp` (no Google/Outlook sync button or synced badge). Provider setup/OAuth lives only in `/tenant/integrations`. | **MISSING** across entire `mobile-app`. |

---

## 4. UI Component & State Inventory

### Modals, Drawers, Controls & Feedback
- **Web (`unified-calendar-app.tsx`):**
  1. Left Desktop Sidebar & Mobile Filter `<Sheet>` (`lines 1765-1909`).
  2. Create Category Modal (`lines 2385-2450`).
  3. Create Event Modal (`lines 2453-2797`) with `OrganizationMemberSelector` (`organization-member-selector.tsx`) and `ReminderSectionEditor` (`lines 325-535`).
  4. Event Detail / Edit Modal (`lines 2800-3498`) — conditional views for Todo projection card, Birthday card, Edit Form, and View Details.
  5. Scheduling Conflict Warning Modal (`lines 3501-3569`) — shows `attendeeConflicts` / `roomConflicts` + `"Proceed Anyway"` (`ignoreConflicts: true`).
  6. Recurrence Scope Modal (`lines 3572-3659`).
  7. Event Audit Trail Modal (`lines 3662-3711`).
  - **Critical Missing States on Web:**
    - **Loading State:** `isLoadingPrimary` (`line 705`) is **destructured and never used** — no skeleton/spinner displays when switching months or initial load.
    - **Error State:** Query errors inside `queryFn` are swallowed (`catch -> return []` at `lines 752-755, 796-798`), showing an empty calendar instead of an error/retry banner.
    - **Confirmation Dialogs:** Uses blocking browser `window.confirm(...)` at `lines 1232, 3466`.
    - **Router Navigation Bug:** Uses full page reloads `window.location.href = ...` (`lines 3378, 3393`) instead of Next `useRouter()`.
- **Mobile (`mobile-app`):**
  - `CalendarSkeleton`, `EmployeeRowSkeleton`, `ErrorState` (with Retry button), `EmptyState`, `SwipeTabView`, `LiquidGlassBackdrop`, inline 2-step Cancel/Delete confirmation rows (`calendar-event-detail.tsx:457-501`), haptics (`notifySuccess`/`notifyError`/`impactLight`), inline banner feedback.

---

## 5. Design System Audit

- **Theme Compliance:** Both Web (`bg-card`, `text-foreground`, `border-border`, `bg-primary`, dark-mode utilities) and Mobile (`useAppTheme()`, `Radius`, `AppText`, `AppSymbol`) predominantly adhere to MasterHRMS root tokens.
- **Verified Inconsistencies:**
  1. **Ignored Title/Mode Props:** `UnifiedCalendarApp` never renders a `<PageHeader>` or `title` (`"Workspace Calendar"` / `"My Schedules & Calendar"`), leaving pages without a unified MasterHRMS top title banner.
  2. **Native Form Element Mismatch:** `OrganizationMemberSelector` (`organization-member-selector.tsx:237-244,350-357`) uses native `<select>` and un-themed `bg-rose-50 text-rose-700` error box lacking dark-mode tokens.
  3. **Browser `window.confirm()`:** Breaks custom modal confirmation standards.
  4. **Hardcoded Saturated Badge Classes:** `DEFAULT_CATEGORY_STYLES` (`unified-calendar-app.tsx:294-312`) mixes saturated solid chips (`bg-teal-600 text-white`) across light/dark surfaces while omitting theme tokens.

---

## 6. Hardcoded, Mock, Static & Inert Classification Matrix

| Element | Location | Classification | Audit Finding |
|---|---|---|---|
| Calendar events, composite HR/ME events, rooms, categories, eligible recipients, audit logs | `unified-calendar-app.tsx:659-1251`, `mobile-app/app/apps/calendar.tsx:106-122` | `REAL_API` | Backed by live React Query requests |
| Fallback category arrays & color swatches | `unified-calendar-app.tsx:294-323,1530`, `calendar-event-form.tsx:46-54`, `mobile-app/utils/calendar.ts:10-31,180-211` | `STATIC_CONFIG` | UI defaults & color palettes |
| `"Asia/Kolkata"` default timezone | `unified-calendar-app.tsx:223,637,1156,3131`, `calendar-event-form.tsx:344` | `HARDCODED` | Ignores `tenant.timezone` / device timezone |
| Sidebar `activeCategories` 11-key initializer | `unified-calendar-app.tsx:572-584` | `HARDCODED` | Custom DB categories omit sidebar filter checkboxes |
| Bottom toolbar `"Calendar Info"` (`BookOpen`) button | `unified-calendar-app.tsx:1751-1757` | `STATIC_CONFIG` / Semi-Inert | Displays static string toast claiming Pusher active regardless of socket state |
| `UnifiedCalendarApp` `mode` & `title` props | `unified-calendar-app.tsx:289-292,537` | `STATIC_CONFIG` / Inert Props | Passed by all 4 pages, never read or rendered |
| `isLoadingPrimary` boolean | `unified-calendar-app.tsx:705` | `STATIC_CONFIG` / Inert State | Never rendered in JSX |
| Payroll Calendar `YEAR_OPTIONS` (`[2025, 2026, 2027]`) | `hr/payroll/calendar/page.tsx:58` | `STATIC_CONFIG` | Fixed year dropdown options |
| Legacy FullCalendar JS fixtures | `CMS/public/assets/js/calendar-data.js`, `CMS/public/ui-assets/js/calendar-data.js` | `MOCK` (Unused) | Legacy demo events not loaded by React App Router |
| Unsplash / fake placeholder attendees or stats | `CMS/src/`, `mobile-app/` | None Found | Zero Unsplash/mock fixtures in Calendar UI |
