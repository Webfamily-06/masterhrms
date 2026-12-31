# Phase 6 — Frontend Route Mapping (`/me/**`)

- Total `CMS/src/app/(workspace)/me/**/page.tsx` files: `104`
- Alias redirects in `CMS/next.config.ts`: `87`
- Canonical non-redirected hubs/routes: `31`

## Primary Hub Routes
| Route | Module | Key Tab / Sub-Component Hardening |
|---|---|---|
| `/me/dashboard` | ESS-01 | Uses shared ESS auth & dashboard API |
| `/me/profile` | ESS-02 | Uses `MeHubTabBar` (`min-h-11`) |
| `/me/attendance` | ESS-03 / ESS-05 | 6 tab/page files wired to `MeQueryErrorBanner` |
| `/me/leave` | ESS-04 | Overview + Encashment/Comp-off wired to `MeQueryErrorBanner` |
| `/me/payroll` | ESS-06 / ESS-07 | 5 tab/page files wired to `MeQueryErrorBanner` |
| `/me/documents` | ESS-08 | `hr/documents/_tabs/vault-tab.tsx` wired to `MeQueryErrorBanner` |
| `/me/approvals` | ESS-09 | Added `sidebarMenu={false}` for 375px mobile tab visibility |
| `/me/lifecycle` | ESS-09 | Resignation & exit lifecycle hub |
| `/me/performance` | ESS-10 | Reviews, awards, feedback wired to `MeQueryErrorBanner` |
| `/me/training` | ESS-10 | Certifications wired to `MeQueryErrorBanner` |
| `/me/notifications` | ESS-11 | Reminders wired to `MeQueryErrorBanner` |
| `/me/organization` | ESS-11 | Announcements, holidays, directory, org chart |
| `/me/helpdesk` | ESS-12 | Tickets tab wired to `MeQueryErrorBanner` |
| `/me/assets` | ESS-12 | Asset requests wired to `MeQueryErrorBanner` |
| `/me/profile?tab=preferences` (`/me/settings`) | ESS-12 | Settings query wired to `MeQueryErrorBanner` |
