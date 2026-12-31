# Phase 5 — Website E2E QA Report

**Target Server:** `http://localhost:3000` (existing Next.js dev server)  
**Viewports Tested:** `chromium` (desktop) and `mobile-iphone-se` (375×667)

## Playwright Results

| Spec | Project(s) | Result | Runtime |
|---|---|---|---|
| `tests/e2e/phase5-manager-portal.spec.ts` | `chromium` + `mobile-iphone-se` | **8/8 passed** | `12.0s` |
| `tests/e2e/phase4-hr-core.spec.ts` | `chromium` | **7/7 passed** | `51.0s` |

## Real Bugs Caught & Fixed by Playwright E2E

1. **P0 `P5-MGR01-001`:** Navigating to `/me/team/hub` returned `HTTP 307 Location: /me/team` due to legacy redirect at `CMS/next.config.ts:505`. Removed redirect; confirmed unauthenticated request now redirects cleanly to `/login?redirect=%2Fme%2Fteam%2Fhub` and authenticated session renders live Manager Command Hub.
2. **Mobile Tab Visibility:** On 375px `mobile-iphone-se`, page-level `<Tabs>` hoisted the 5 triggers into the collapsed mobile sidebar (`CMS/src/components/ui/tabs.tsx`), leaving tabs unreachable without opening the drawer. Set `sidebarMenu={false}` on `/me/team/hub` so all 5 tabs remain directly tappable on both mobile and desktop.

## Verified Flows

- `/me/team/hub`: KPI cards, `Masked PII` badge, `••••9876K` redacted statutory value, `Shift Swap Requests (1)`, switching across `Team Attendance`, `Shifts & Swaps`, and `Decision History` tabs, overflow ≤ 4px on both viewports.
- `/me/team`: Direct report cards, `Present Today` and `On Leave` attendance badges, `Active`/`All` filter, overflow ≤ 4px.
- `/me/approvals`: Masked PII badge & summary, filtering by `shift_swap`.
- `/me/leave/team-calendar`: `Direct Reports` toggle triggers `?scope=direct_reports` API call, displays branch/company holidays.
