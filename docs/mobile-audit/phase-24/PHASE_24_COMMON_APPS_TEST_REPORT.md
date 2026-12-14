# MASTERHRMS Phase 24 — Common Apps Test Report

**Date:** 2026-12-14  
**Registry:** `MOBILE_COMMON_APPS_REGISTRY` in `mobile-app/utils/navigation-registry.ts` (Chat, Calendar, Tasks & To-Do, **Mail**, Projects, Leads, Sales, Tickets, Reminders).

---

## 1. Common Apps Route, Guard & Integration Status

| Application | Mobile Route / Component | Stack Registration & Guard Verification | API Verification |
| :--- | :--- | :--- | :--- |
| **Mail** | `mobile-app/app/apps/mail.tsx` | Confirmed `<Stack.Screen name="apps/mail" />` mounted in `mobile-app/app/_layout.tsx` (`DEF-24-02`); permitted for authorized Employee (`allowed === true`); unauthenticated `/apps/mail` redirects to `/auth/login` (Playwright) | Live `GET /api/user/email-accounts` returns `401` unauthenticated on `localhost:4000`; `<ErrorState>` verified |
| **Projects** | `mobile-app/app/apps/projects.tsx`, `app/apps/projects/[id].tsx` | Permitted when core module `projects` is enabled and permission granted (`project.projects.view`). Fixed `minWidth: 356` overflow (`DEF-24-05`) | Source & Automated test verified |
| **Sales & CRM (`leads`, `sales`)** | `app/apps/leads.tsx`, `app/apps/sales.tsx` | Dynamically hidden/blocked when `commerce` core module is disabled (`evaluateMobileRouteAccess('/apps/sales', employee)` = `false`); `/api/sales` mounted in `server/src/` | Automated test (`Vitest`) & Source verified |
| **Helpdesk / Tickets** | `app/apps/tickets.tsx`, `tickets/[id].tsx` | Protected under `/apps/*` guard (`!token -> /auth/login`); `/api/helpdesk/tickets` mounted in `server/src/` | Source verified |
| **Chat & Calling** | `app/chat/*`, `GlobalCallOverlay`, `ChatRealtimeProvider` | Backend router tests in `chat-mobile-readiness.test.ts` pass within the `52/52` server suite; `/api/chat/*` verified mounted | Source & Server unit test verified |
| **Calendar, Tasks, To-Do, Reminders** | `app/apps/*` (`tasks`, `todo`, `reminders`, `calendar`) | Subject to centralized `evaluateMobileRouteAccess()` and `!token` global route guard; `/api/v1/internal-reminders` mounted in `server/src/` | Source & Automated test verified |

---

## 2. Interactive Runtime Scope
- Authenticated cross-account Mail IMAP/SMTP sync, live WebRTC Web-to-Mobile call signaling, and Calendar event mutations require authenticated user pairs and STUN/TURN media testing beyond the offline/emulator smoke checks completed here.
