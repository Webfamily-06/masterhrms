# MasterHRMS Unified Calendar — Web (`CMS/`) QA Report

**Audit Target:** `CMS/src/components/calendar/unified-calendar-app.tsx` (`3,716` LOC), `CMS/src/app/(workspace)/{hr,me}/calendar/page.tsx`, `CMS/src/app/(workspace)/{hr,me}/meetings/page.tsx`, `CMS/src/components/layout/WorkspaceShell.tsx`, `CMS/src/lib/socket.ts`, `CMS/src/components/chat/unified-chat-app.tsx`, `CMS/src/components/mail/mail-utility-panel.tsx`  
**Static Verification:**
- `CMS` `npx tsc --noEmit`: **PASS (`0` errors)**
- `CMS` ESLint (5 Calendar/Meetings files): **FAIL — Exit `1`, `65` problems (`46` errors, `19` warnings)** (`@typescript-eslint/no-explicit-any`, `react-hooks/exhaustive-deps`, unused vars, `@next/next/no-img-element`)
- `CMS` Automated UI Tests: **`0` test/spec files found**
- Live Browser Screenshots: **PENDING / BLOCKED** (requires isolated test DB; zero mutations permitted against remote Supabase)

---

## 1. Confirmed Web Defects

### High Severity (`P1`)
1. **`CAL-DEF-011` — Public Booking Frontend Missing & Broken Copy Link:**
   - There is **no `/book/[tenantId]/[slug]` App Router page** anywhere under `CMS/src/app`.
   - `CMS/src/app/(workspace)/hr/meetings/page.tsx:1460-1461` copies `/api/calendar/public/bookings/${tenantId}/${slug}` (a raw JSON API URL) instead of a navigable user-facing booking page.
2. **`CAL-DEF-012` — Raw Recipient UUIDs & Unhydrated Event Details:**
   - `CMS/src/components/calendar/unified-calendar-app.tsx:101-109, 3258-3260, 1289` renders raw `{s.recipientId}` UUID strings in Event Details and CSV exports instead of `s.recipientName` / user display fields.
   - `openEventDetails` (`lines 1140-1166`) uses the unhydrated list item instead of calling Stage B `GET /api/calendar/events/:id`.
   - Share mutations (`lines 1039, 1056`) read `res?.shares` and miss the `{ data }` API response envelope.
3. **`CAL-DEF-013` — Timezone / UTC Date Bucketing Shift & Recurrence Edit Loss:**
   - `unified-calendar-app.tsx:718, 2045-2046, 2150-2151, 2246, 2254` groups events using `e.startDate.startsWith(dayStr)` — comparing raw UTC ISO strings against local calendar dates, causing evening/early-morning events to appear on the wrong day in non-UTC timezones.
   - Formats display times in the browser's timezone while printing `selectedEvent.timezone` (`line 3131`) verbatim, creating contradictory labels; defaults to `"Asia/Kolkata"`.
   - Edit Event dialog (`lines 1157, 2902-3081`) omits recurrence controls and `allDay` toggle.
   - Conflict `"Schedule Anyway"` override (`lines 3560-3561`) drops `recurrenceScope`.
4. **`CAL-DEF-014` — Swallowed 403 Calls, Dead Loading Indicator & Cache/Realtime Desync:**
   - `unified-calendar-app.tsx:764-766` queries `/hr/calendar/events` for employees visiting `/calendar` (`mode === "unified"`), silently swallowing the resulting `403`.
   - `isLoadingPrimary` (`line 705`) is unused; query errors are swallowed, hiding real API failures.
   - `isUserOwnerOrAdmin` (`lines 1515-1521`) enables Edit/Delete buttons on read-only composite items for `admin` and `super_admin`.
   - Chat (`unified-chat-app.tsx:5456`) invalidates `["calendar", "events"]` rather than actual Calendar query keys (`hr-calendar-composite-events`, etc.).
   - Pusher listener misses `["hr-calendar-composite-events"]` and Socket.IO (`socket.ts:708-722`) binds zero `calendar:*` events.

### Medium / Minor (`P2`–`P3`)
5. **`CAL-DEF-019` — Missing Views, Navigation Search Gaps & Invalid Mail Quick-Event Payload:**
   - Missing **Year view**, true hourly **Week/Day** grid, and **ICS Import UI** on Web.
   - `WorkspaceShell.tsx` omits `/hr/calendar` from ⌘K global command search and omits `/tenant/calendar` in `isTenantAdminOnlyRoute`.
   - Dead `/apps/calendar` reference remains in CMS navigation/codebase.
   - `mail-utility-panel.tsx:1097` submits invalid visibility values `"shared"` / `"public"` when creating events from Mail.
6. **ESLint Quality Regression:** `65` lint errors/warnings on core Calendar/Meetings files indicate un-typed `any` usage and React hook dependency bugs.
