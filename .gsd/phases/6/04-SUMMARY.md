---
phase: 6
plan: 4
completed_at: 2026-12-08T12:03:00Z
status: complete
---

# Summary: Plan 6.4 — Mobile Super-App Suites (CRM Leads, Support Tickets) & Dynamic RBAC Launcher Hub

## Results

- **Tasks:** 3/3 completed
- **Commits:** 0 (deferred to orchestrator wave commit; no `git add` / `git commit` executed)
- **Verification:** Passed (`npm --prefix mobile-app run typecheck` exited `0` with `0` errors; ESLint on all 4 modified files exited `0` with `0` errors and `0` warnings; programmatic audit confirmed `0` raw emojis, `0` `TouchableOpacity`, and `0` falsy `&&` JSX expressions across all 4 files)

---

## Tasks Completed

| Task | Description | Status |
|------|-------------|--------|
| 1 | Build `mobile-app/app/apps/leads.tsx` (WorkDo CRM Lead Management Mobile Suite) with `@shopify/flash-list`, memoized `LeadRow`, KPI strip, stage filter pills, search, one-tap Call/Email/WhatsApp `Linking.openURL`, stage advancement (`new -> qualified -> proposal -> won`), and native `pageSheet` New Lead modal | Complete |
| 2 | Build `mobile-app/app/apps/tickets.tsx` (WorkDo Support Ticket Mobile Suite) with `@shopify/flash-list`, memoized `TicketRow`, KPI strip, status filter pills, search, SLA indicators, native `pageSheet` Create Ticket modal, and Ticket Detail & Reply Composer modal | Complete |
| 3 | Wire Stack routes (`apps/projects`, `apps/sales`, `apps/leads`, `apps/tickets`), authenticated `getMobileBootstrap` hydration, and NetInfo `syncOfflinePunchesV2` (with `syncOfflinePunches` fallback) in `mobile-app/app/_layout.tsx`; add dynamic RBAC-gated **Enterprise Super-App Suites** launcher with safe least-privilege fallback (`['attendance', 'tickets']`) in `mobile-app/app/(tabs)/apps.tsx` while preserving all Quick 5 `apps-quick-*` testIDs and 4 ESS categories | Complete |

---

## Files Created / Modified

| File | Change Type | Summary |
|------|-------------|---------|
| `mobile-app/app/apps/leads.tsx` | Created | WorkDo CRM Lead Management Mobile Suite using `SafeAreaView`, `<OfflineBanner />`, `<ScreenHeader />`, hoisted `Intl.NumberFormat` / `Intl.DateTimeFormat`, `useQuery(['mobile-leads'], hrmsApi.getMobileLeads)`, 3-metric KPI strip (`Total Leads`, `Pipeline Value`, `Won Deals`), search bar, horizontal stage filter pills (`All`, `New`, `Qualified`, `Proposal`, `Won`, `Lost`), `FlashList` with `React.memo`-wrapped `LeadRow` and pre-computed `StyleSheet.create` theme styles (zero inline style objects inside list items), sanitized one-tap `tel:` / `mailto:` / `https://wa.me/` `Linking.openURL` actions, one-tap `Advance Stage` (`new -> qualified -> proposal -> won` via `hrmsApi.updateMobileLeadStage`, normalizing legacy `'lead'` rows under `'new'`), and native `pageSheet` Add Lead modal (`hrmsApi.createMobileLead`). |
| `mobile-app/app/apps/tickets.tsx` | Created | WorkDo Support Ticket Mobile Suite using `SafeAreaView`, `<OfflineBanner />`, `<ScreenHeader />`, hoisted `Intl.DateTimeFormat` formatters, `useQuery(['mobile-tickets'], hrmsApi.getMobileTickets)`, 2x2 KPI strip (`Open`, `In Progress`, `High Priority`, `Resolved`), search bar, horizontal status filter pills (`All`, `Open`, `In Progress`, `Resolved`), `FlashList` with `React.memo`-wrapped `TicketRow`, priority/status `<AppBadge>` indicators, live SLA calculation (`SLA Met`, `SLA Breached`, remaining hours), native `pageSheet` Create Ticket modal (`hrmsApi.createMobileTicket`), and native `pageSheet` Ticket Detail & Reply Composer modal (`hrmsApi.replyMobileTicket` with optimistic reply visibility). |
| `mobile-app/app/(tabs)/apps.tsx` | Modified | Added minimal `useAppStore` selectors (`mobileBootstrap`, `setMobileBootstrap`, `token`, `isOnline`) plus live `useQuery(['mobile-bootstrap'])` sync and a **Refresh Modules** pill (`testID="apps-refresh-modules"`). Added the **Enterprise Super-App Suites** launcher right below the Quick Productivity Hub showcasing all 5 WorkDo consolidated suites (`Attendance`, `Projects`, `Field Sales`, `CRM Leads`, `Support Tickets` mapped to `/(tabs)/attendance`, `/apps/projects`, `/apps/sales`, `/apps/leads`, `/apps/tickets`) dynamically gated by `mobileBootstrap.enabledModuleKeys`, safely defaulting to `['attendance', 'tickets']` when bootstrap has not loaded so restricted roles never flash Sales/Leads/Projects, and displaying role `badgeCount` pills. Preserved 100% of Quick 5 `apps-quick-*` testIDs and all 4 ESS categories (`/ess/*`). |
| `mobile-app/app/_layout.tsx` | Modified | Registered `<Stack.Screen>` entries for `apps/projects`, `apps/sales`, `apps/leads`, and `apps/tickets`. Added authenticated online `useEffect` hydration calling `hrmsApi.getMobileBootstrap()` -> `queryClient.setQueryData(['mobile-bootstrap'], manifest)` & `setMobileBootstrap(manifest)` (failing softly offline so cached manifest remains intact). Upgraded NetInfo reconnect sync to call `hrmsApi.syncOfflinePunchesV2(pending)` with graceful fallback to `hrmsApi.syncOfflinePunches(pending)`. |

---

## Verification Evidence

| Check | Command | Result |
|-------|---------|--------|
| TypeScript Typecheck | `npm --prefix mobile-app run typecheck` | **PASS** — `tsc --noEmit` exited `0` (`0` errors) |
| ESLint (incl. React Compiler) | `npx eslint "app/apps/leads.tsx" "app/apps/tickets.tsx" "app/(tabs)/apps.tsx" "app/_layout.tsx"` (in `mobile-app/`) | **PASS** — exited `0` (`0` errors, `0` warnings) |
| Zero Emojis & RN Rules Audit | Node Unicode pictographic + `TouchableOpacity` + falsy `&&` JSX scan across all 4 files | **PASS** — `0` emojis, `0` `TouchableOpacity`, `0` falsy `&&` JSX renders in all 4 files |
| Launcher & Route Integrity Audit | Programmatic check of `apps-quick-*`, 4 ESS categories, 5 suite routes, `SAFE_DEFAULT_SUPERAPP_KEYS`, and `_layout.tsx` routes/bootstrap/syncV2 | **PASS** — all assertions `true` |

---

## Must-Haves Confirmed

- [x] `mobile-app/app/apps/leads.tsx` delivers the WorkDo CRM Lead Management Mobile App with `FlashList`, stage filter pills, sanitized one-tap Call/Email/WhatsApp `Linking` actions, stage advancement, and Add Lead modal.
- [x] `mobile-app/app/apps/tickets.tsx` delivers the WorkDo Support Ticket Mobile App with `FlashList`, priority/status/SLA badges, Create Ticket modal, and Ticket Detail & Reply composer modal.
- [x] `mobile-app/app/(tabs)/apps.tsx` dynamically gates all 5 WorkDo Super-App Suites via `mobileBootstrap.enabledModuleKeys` (safe least-privilege fallback `['attendance', 'tickets']`) while preserving 100% of Quick 5 `apps-quick-*` buttons and all 4 ESS categories.
- [x] `mobile-app/app/_layout.tsx` registers `apps/projects`, `apps/sales`, `apps/leads`, and `apps/tickets`, hydrates `GET /api/v1/mobile/bootstrap`, and prefers `syncOfflinePunchesV2` on reconnect with graceful fallback.
