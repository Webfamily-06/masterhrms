# MASTERHRMS Calendar Stage E — Push Notifications & Deep-Link Report

**Date:** 2026-12-17  
**Files:** `mobile-app/store/app-store.ts`, `mobile-app/services/push-notifications.ts`, `mobile-app/app/_layout.tsx`, `mobile-app/utils/calendar.ts`, `mobile-app/app/apps/calendar.tsx`

---

## 1. Supported Deep-Link Normalization (`resolveCalendarDeepLink`)

`resolveCalendarDeepLink(rawPath, canUseHrRoutes)` safely normalizes:
- Full origins (`https://www.masterhrms.com/...`) and custom URL schemes (`masterhrms://...`)
- `/calendar`, `/apps/calendar`, `/hr/calendar`, `/me/calendar`, `/tenant/calendar` -> `/apps/calendar${query}` (preserving `?eventId=` and `?date=YYYY-MM-DD`)
- `/calendar/events/:id` -> `/apps/calendar?eventId=:id`
- `/me/meetings`, `/meetings` -> `/ess/meetings${query}`
- `/hr/meetings` -> `/hr/meetings${query}` when `activeWorkspaceMode === 'hr' && isHrUser(user)`, otherwise downgraded cleanly to `/ess/meetings${query}`

## 2. Cold-Start & Logged-Out Preservation

1. When a push notification tap or protected URL arrives before authentication or before `user.authContextHydrated` resolves, `push-notifications.ts` and `app/_layout.tsx` store the raw target in `useAppStore.getState().setPendingDeepLink(...)`.
2. After login and `mergeAuthMe` complete (`hydrated && token && user?.authContextHydrated && !isLocked`), `_layout.tsx` replays `pendingDeepLink`, resolves role-appropriate routes via `resolveCalendarDeepLink`, checks `evaluateMobileRouteAccess` (falling back to `/ess/notifications` if access is denied), clears `pendingDeepLink`, and navigates.
3. `CalendarAppScreen` reads `useLocalSearchParams<{ eventId?: string; date?: string }>()` with deduplicated `handledRouteEventRef`, pushing `/sheets/calendar-event-detail?eventId=...`, which fetches live state from `GET /api/calendar/events/:id` even when local caches are empty and renders explicit 403/404/network states cleanly.
4. `signOut` clears `pendingDeepLink` so zero cross-session redirect state persists across users.
