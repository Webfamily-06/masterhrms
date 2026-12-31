# PHASE 2 — MODULE REPORT: CMS, BLOGS, FILE MANAGER & PLATFORM SUPPORT OPERATIONS (SA-14 & SA-15)

**Phase:** Phase 2 of 11 — Super Admin Portal Transformation  
**Modules Covered:**
- **SA-14:** CMS, Blogs, Case Studies, Guides, Enquiries & Unified File Manager (`P2-SA14-001` through `P2-SA14-006`)
- **SA-15:** Platform Support Desk, Bug Reports, Support Agents, SLA Policies, Escalation Rules & Cron Maintenance (`P2-SA15-001` through `P2-SA15-005`)  
**Date:** 31 December 2026  
**Status:** **11 / 11 VERIFIED** (including all **3 / 3 P0** critical security fixes)

---

## 1. Executive Summary

Modules **SA-14** and **SA-15** closed the final **11** code-executable findings of Phase 2, including a critical unauthenticated secret leak (`P2-SA14-001`), cookie-based authentication failures across CMS & File Manager (`P2-SA14-002`, `P2-SA14-003`), silent PUT data loss on all three Support Ops configuration routers (`P2-SA15-002`), auto-seeded fake support agents and fake-latency unmapped cron triggers (`P2-SA15-001`), and unbounded platform queries (`P2-SA15-005`).

---

## 2. SA-14 — CMS, Blogs & File Manager Findings

| Finding ID | Priority | Defect Summary | Verified Remediation |
|---|---|---|---|
| **P2-SA14-001** | **P0** | Unauthenticated `GET /api/cms/blogs/:id` lacked `blog-*` slug scoping and internal slug blocking, enabling disclosure of `system-platform-settings` secrets. | Scoped `GET`, `PUT`, and `DELETE /api/cms/blogs/:id` in `server/src/routes/cms.routes.ts` strictly to `{ slug: { startsWith: "blog-" } }` or `"resource-blogs"` and blocked `isInternalCmsSlug(...)` with `404`. |
| **P2-SA14-002** | **P0** | `GET /cms/pages` returned unredacted secrets, `PUT /cms/pages/:slug` persisted plaintext secrets into `CmsPage` JSON, and `cmsRouter.use` ignored HttpOnly auth cookies. | Wired `extractRequestAuthToken(req)` into `cmsRouter.use`, redacted internal pages on `GET /cms/pages` via `redactPlatformSettingsContent()`, and stripped secrets on `PUT /cms/pages/:slug` via `stripSecretsFromPlatformCmsContent()`. |
| **P2-SA14-003** | **P0** | Unified File Manager batch ZIP download and batch malware scan omitted `credentials: "include"` (`401` on HttpOnly cookie auth), and `handleBatchScan` ignored `!res.ok` reporting `"All clean!"` on error. | Added `credentials: "include"` to both `fetch()` calls in `CMS/src/components/apps/file-manager/unified-file-manager.tsx` and enforced explicit `if (!res.ok) throw new Error(...)` handling in `handleBatchScan`. |
| **P2-SA14-004** | **P2** | `DELETE /cms/pages/:slug` & `/blogs/:id` bypassed `PROTECTED_CMS_SLUGS`, lacked Super Admin audit logging, and CMS UI omitted 5 live system config slugs from deletion protection. | Added centralized `PROTECTED_CMS_SLUGS` + `isInternalCmsSlug` `409 PROTECTED_SYSTEM_PAGE` enforcement and `writeSuperAuditLog` across blog & page mutations; added all 5 missing system slugs to `CMS/src/app/super/cms/page.tsx`. |
| **P2-SA14-005** | **P1** | CMS Grid view lacked Publish/Delete actions & pagination; FAQ/Testimonial/Guide reorder corrupted hidden items while filtered; Case Studies had 1-char slug freeze, unguarded base64 uploads, and broken slug-rename PUT; Enquiries lacked error states & pagination. | Updated `CMS/src/app/super/cms/page.tsx`, `CMS/src/components/cms/guide-manager-studio.tsx`, `CMS/src/app/super/case-studies/page.tsx`, and `CMS/src/app/super/enquiries/page.tsx` with grid actions/pagination, filtered-reorder guards, MIME/1.5 MB upload guard, `PUT /cms/pages/by-id/:id`, `slugManuallyEdited` tracking, formula-safe CSV, and error + Retry banners. |
| **P2-SA14-006** | **P2** | Duplicate blog edit route (`/super/blogs/[id]`), ignored `?category=` deep-link, 600+ lines of dead inline editor modal, divergent default categories, and silent query catch blocks. | Updated `CMS/src/components/cms/blog-manager-studio.tsx` to read `?category=` on mount, removed the dead inline editor modal, aligned `DEFAULT_CATEGORIES`, exposed `isBlogsError` + Retry; added canonical redirect on `CMS/src/app/super/blogs/[id]/page.tsx` and error banner on `CMS/src/app/super/blogs/categories/page.tsx`. |

---

## 3. SA-15 — Support Operations & Maintenance Findings

| Finding ID | Priority | Defect Summary | Verified Remediation |
|---|---|---|---|
| **P2-SA15-001** | **P1** | `GET /super/support/agents` auto-seeded 5 fake dummy agents (`DEFAULT_AGENTS`) into DB; `POST /api/system/cronjobs/:id/run` simulated fake random latency (`100–300ms`) and returned HTTP 200 on unmapped jobs. | Removed `DEFAULT_AGENTS` auto-seeding in `server/src/routes/super.routes.ts` (returns honest `[]`); updated `server/src/routes/hrm-extensions.routes.ts` to reject unmapped job codes with HTTP `501 UNMAPPED_CRON_JOB` and real elapsed `duration`. |
| **P2-SA15-002** | **P1** | `PUT` handlers for Support Agents (`availability`, `ticketsAssigned`, `ticketsResolved`), SLA Policies (`firstResponseTime`, `resolutionTime`, `escalationTime`, `escalatesTo`), and Escalation Rules (`triggerType`, `condition`, `escalationLevel`, `escalatesTo`, `timeThreshold`, `actionType`) dropped UI edits silently due to field mismatches. | Aligned all three `PUT` handlers in `server/src/routes/super.routes.ts` with canonical UI & legacy fields while preserving backwards compatibility. |
| **P2-SA15-003** | **P1** | Support Desk agent assignment was never persisted to ticket records; missing error states, pagination, and Resolve confirmation; backend omitted ticket bounds, `adminNotes` update, POST audit logs, and cache invalidation + socket broadcast on add-on activation. | Updated `server/src/routes/platform-support.routes.ts` (`take: 200`, `adminNotes` persistence, `PLATFORM_TICKET_CREATED` / `PLATFORM_TICKET_MESSAGE_POSTED` audit logs, `invalidateAuthCache`, `invalidateCmsAddonsCache`, `broadcastToTenant`) and `CMS/src/app/super/support/page.tsx` (persisted assignment via `PUT`, error state + Retry, 15/page pagination, `ConfirmationDialog` on Resolve, formula-safe CSV). |
| **P2-SA15-004** | **P1** | Bug Reports lacked loading/error states & pagination; Escalation Rules rendered Inactive rules with green Active badge and omitted `status` from Edit; SLA Policies & Escalation Rules had dead checkboxes, broken `encodeURI` CSV, and silent error catches; Agents lacked error state & pagination. | Updated `CMS/src/app/super/bug-reports/page.tsx`, `CMS/src/app/super/escalation-rules/page.tsx`, `CMS/src/app/super/sla-policies/page.tsx`, and `CMS/src/app/super/agents/page.tsx` with explicit loading/error states + Retry, Inactive badge styling + Edit status selector, safe `Blob` formula-neutralized CSV, 15/page pagination, and removal of dead checkboxes. |
| **P2-SA15-005** | **P2** | `GET /super/bug-reports` ran an unbounded `prisma.tenant.findMany()`; `systemMaintenanceRouter` (`/api/system/cronjobs*`) lacked `superAuditMiddleware`. | Bounded `GET /super/bug-reports` tenant lookup in `server/src/routes/common-flows.routes.ts` to unique report `tenantIds` (`slice(0, 500)`, `take: 500`) and mounted `superAuditMiddleware("system-maintenance")` on `systemMaintenanceRouter` in `server/src/routes/hrm-extensions.routes.ts`. |

---

## 4. Files Modified

### Backend (`server/`)
- `server/src/routes/cms.routes.ts`
- `server/src/routes/super.routes.ts`
- `server/src/routes/platform-support.routes.ts`
- `server/src/routes/common-flows.routes.ts`
- `server/src/routes/hrm-extensions.routes.ts`

### Frontend (`CMS/`)
- `CMS/src/components/apps/file-manager/unified-file-manager.tsx`
- `CMS/src/app/super/cms/page.tsx`
- `CMS/src/components/cms/guide-manager-studio.tsx`
- `CMS/src/app/super/case-studies/page.tsx`
- `CMS/src/app/super/enquiries/page.tsx`
- `CMS/src/components/cms/blog-manager-studio.tsx`
- `CMS/src/app/super/blogs/categories/page.tsx`
- `CMS/src/app/super/blogs/[id]/page.tsx`
- `CMS/src/app/super/support/page.tsx`
- `CMS/src/app/super/bug-reports/page.tsx`
- `CMS/src/app/super/escalation-rules/page.tsx`
- `CMS/src/app/super/sla-policies/page.tsx`
- `CMS/src/app/super/agents/page.tsx`

### Automated Test Suites Added
- `server/src/tests/phase2-sa14-cms-files.test.ts`
- `server/src/tests/phase2-sa15-support-ops.test.ts`
- `CMS/src/tests/phase2-sa14-cms-files.test.ts`
- `CMS/src/tests/phase2-sa15-support-ops.test.ts`

---

## 5. Verification Evidence

- **Server TypeScript (`npx --prefix server tsc --noEmit`):** **0 errors**
- **`server/src/tests/phase2-sa14-cms-files.test.ts`:** **3 / 3 PASS**
- **`server/src/tests/phase2-sa15-support-ops.test.ts`:** **4 / 4 PASS**
- **`server/src/tests/phase2-security-p0.test.ts`:** **14 / 14 PASS** (zero regressions on existing P0 CMS security suite)
- **`CMS/src/tests/phase2-sa14-cms-files.test.ts`:** **3 / 3 PASS**
- **`CMS/src/tests/phase2-sa15-support-ops.test.ts`:** **2 / 2 PASS**
- **Database Schema / Migration Safety:** Zero changes to `server/prisma/schema.prisma`, zero migrations generated or executed.
