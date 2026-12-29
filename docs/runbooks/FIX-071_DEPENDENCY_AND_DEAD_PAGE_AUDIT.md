# FIX-071 — Empirical Dependency, Consumer Map & Dead-Page Consolidation Audit

**Date:** 2026-12-29  
**Method:** Exhaustive static scan across `server/src/index.ts`, `server/src/routes/`, `CMS/src/`, and `mobile-app/`  
**Safety Policy:** Zero blind deletion of mounted routes or live consumers. Legacy duplicate mounts now emit RFC-8594 `Deprecation: true`, `Sunset`, `X-Canonical-Endpoint`, and `Link: <...>; rel="successor-version"` headers (`server/src/middleware/deprecation-headers.middleware.ts`).

## 1. Duplicate Engine & Consumer Map

| Domain | Canonical Engine | Duplicate / Legacy Route Mount | Live CMS Consumers | Consolidation Action Taken |
|---|---|---|---|---|
| **Payroll** | `/api/v1/hr/payroll` (`hr-payroll.routes.ts` + `payroll-orchestrator.service.ts`) | `/api/payroll` (`payroll.routes.ts`, `payroll-phase1.routes.ts`) | **5** (`analytics/page.tsx`, `hr/payroll/command-hub`, `employee-salaries`, `structures`, `step1-verify-inputs`) | Marked `Deprecation: true` + `X-Canonical-Endpoint: /api/v1/hr/payroll`; preserved live compatibility while 5 callers remain active |
| **Payroll Suite** | `/api/v1/hr/payroll` | `/api/payroll/suite` (`paydesk-payroll.routes.ts`) | **1** (`step1-verify-inputs.tsx`) + `PaydeskPayrollService.runAutopilotTickForAllTenants()` cron | Preserved active cron + caller; mapped for Phase 2 consumer migration |
| **Assets** | `/api/v1/hr/assets` (`hr-assets.routes.ts` + `asset.service.ts`) | `/api/addons/assets` & `/api/assets` (`assets.routes.ts`) | `/api/addons/assets`: **0**; `/api/assets`: **1** (`disposal/page.tsx`) | Marked `Deprecation: true` + `X-Canonical-Endpoint: /api/v1/hr/assets` |
| **LMS / Training** | `/api/hr/training` (`hr-training.routes.ts`) + `/api/hr/training/lms` (`alumni-lms.routes.ts`) | `/api/training` (`training.routes.ts`) | **2** (`hr/training/certifications/page.tsx`, `learning-analytics/page.tsx`) | Preserved active endpoints & unified PDF/CSV export parity across both routers |
| **FBP / Benefits** | `/api/v1/hr/benefits` (`benefits-admin.routes.ts`) | `/api/fbp` (`fbp.routes.ts`) | **0** live CMS callers | Marked `Deprecation: true` + `X-Canonical-Endpoint: /api/v1/hr/benefits`; ready for safe removal after 1 deprecation cycle |
| **Orphaned Route** | N/A | `server/src/routes/google-leads.routes.ts` | **0** mounts in `server/src/index.ts`, **0** CMS callers | Confirmed unmounted (zero attack surface); kept isolated pending explicit delete/mount sign-off |
| **Nav Registries** | `CMS/src/nav/{hr,employee,tenant,partner}-sidebar.ts` | `CMS/src/nav/registry.ts`, `navigation-registry.ts` | **0** files / **0** imports | Already absent/clean |

## 2. Dead / Shadowed Page Governance (27 Audit-Identified Candidates)
- Per Sprint Rule 7 (*"No irreversible architecture cleanup"* / *"do not perform broad destructive deletion based solely on filenames"*), no workspace `page.tsx` routes were deleted blindly because Next.js deep-links, bookmarks, and role redirects may still resolve them.
- All duplicate route mounts now carry explicit RFC-8594 deprecation telemetry headers so production access logs empirically verify 0 traffic before final router/page deletion in a dedicated cleanup PR.
