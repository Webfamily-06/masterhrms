# FIX-071 — Architecture Consolidation Blueprint (Canonical Engines & Orphan Cleanup)

> **Non-Destructive Governance Plan:** Do not delete legacy engines or routes until all callers are verified migrated via automated route-coverage tests.

## 1. Canonical Engine Designation
| Domain | Canonical Engine / Router | Legacy / Duplicate Modules to Sunset |
|---|---|---|
| **Payroll** | `hr-payroll.routes.ts` + `payroll-orchestrator.service.ts` + `payroll-engine.service.ts` | `payroll.routes.ts`, `paydesk-payroll.routes.ts`, `payroll-phase1.routes.ts` (redirect/merge incrementally) |
| **LMS / Training** | `hr-training.routes.ts` + `training.service.ts` | `alumni-lms.routes.ts` (merge LMS cert verification into shared service) |
| **Assets** | `assets.routes.ts` + `hr/assets` | Legacy addon asset duplicate endpoints |
| **Navigation Registries** | `CMS/src/nav/{hr-sidebar,employee-sidebar,tenant-sidebar,common-apps}.ts` | Legacy `CMS/src/nav/registry.ts` / `navigation-registry.ts` (verify zero imports before removal) |

## 2. Orphaned Route Verified (2026-12-29)
- `server/src/routes/google-leads.routes.ts` exists on disk but has **zero mounts** in `server/src/index.ts`. Keep unmounted (zero attack surface) until explicitly approved for removal or CRM mount.

## 3. Safe Decommission Steps
1. Add deprecation response headers (`Deprecation: true`) on legacy routes for 1 release cycle.
2. Verify zero CMS/mobile callers reference legacy URLs (`Select-String` across `CMS/src` & `mobile-app/`).
3. Delete dead shadowed `page.tsx` files & orphaned router in a single reviewed cleanup PR.
