# MASTERHRMS Calendar Stage E — Deferred Issues & Known Boundaries

**Date:** 2026-12-17

---

## 1. Interactive Native Device & Simulator QA Pending

- Physical Android hardware (`adb devices`: 0 attached) and live iOS simulator/device UI execution (`xcrun simctl`: 0 booted simulators) have not yet been executed interactively against a staging API. Metro Hermes `.hbc` bundles and Expo config validation succeeded for both Android and iOS.

## 2. External Two-Way Provider Sync & Non-Jitsi Conferencing

- Consistent with Stage D and Stage E governance, external OAuth synchronization (`google-calendar`, `outlook-calendar`, `ios-calendar`) remains explicitly deferred; mobile displays live backend provider states (`Live`, `Planned`, `Provider Not Configured`) without fabricating sync success or external URLs.

## 3. Inherited Stage D Backend / Schema Boundaries (Preserved Intact)

- Zero Prisma schema edits or migrations were executed in Stage E:
  - Public booking configuration and appointments continue using workspace `Setting` JSON storage via existing backend APIs.
  - Custom category management (`POST/PUT/DELETE /api/calendar/categories`) and Booking Type schema authoring remain administrative settings managed on Web until/if dedicated mobile admin settings builders are scoped in a future stage.
  - Native OS two-way calendar read/write (`expo-calendar` / EventKit / Android CalendarProvider) is intentionally excluded to avoid unlinked native build modifications; mobile uses native `.ics` share sheet (`expo-sharing`) + notification deep links cleanly.

## 4. Pre-Existing Unrelated Mobile Workspace Lint / TS Noise

- `npx tsc --noEmit` across the entire `mobile-app/` reports `166` pre-existing errors in non-Calendar modules (`components/hr/operations-panels.tsx`, `app/apps/mail.tsx`, `components/ess/manager-and-parity-panels.tsx`, and pre-existing lower panels of `enterprise-addon-panels.tsx`). All Stage E Calendar, Meetings, Public Booking, Realtime, and Deep-Link modules compile with **0** TypeScript errors.
