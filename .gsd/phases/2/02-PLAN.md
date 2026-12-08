---
phase: 2
plan: 2
wave: 1
depends_on: []
files_modified:
  - server/src/services/performance-gamification.service.ts
  - server/src/routes/hr-performance.routes.ts
  - CMS/src/app/(workspace)/performance-indicator/page.tsx
  - server/src/services/__tests__/performance-gamification.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "PerformanceGamificationService implements a tenant-scoped dual-currency Team Points -> XP Budget -> Leaderboard engine closing WorkDo Performance Indicator parity"
    - "Anti-self-award guard prevents any employee from awarding Team Points to themselves, and monthly manager point budgets prevent arbitrary point inflation"
    - "hr-performance.routes.ts exposes /gamification/leaderboard, /gamification/wallet/:employeeId, /gamification/budget, /gamification/award-points, and /gamification/convert-xp"
    - "CMS/src/app/(workspace)/performance-indicator/page.tsx adds a live Gamification Leaderboard & Team Points Award tab adhering strictly to AGENTS.md Root UI standard"
  artifacts:
    - "server/src/services/performance-gamification.service.ts exists and exports PerformanceGamificationService"
    - "server/src/routes/hr-performance.routes.ts mounts gamification endpoints"
    - "CMS/src/app/(workspace)/performance-indicator/page.tsx renders live Leaderboard & Award Points UI"
    - "server/src/services/__tests__/performance-gamification.test.ts passes under vitest"
  key_links:
    - "hr-performance.routes.ts delegates all /gamification/* calls to PerformanceGamificationService"
    - "performance-indicator/page.tsx calls /hr-performance/gamification/* with safe unwrap res?.data || res || {}"
---

# Plan 2.2: Performance Gamification Engine (Team Points, XP Budgets & Leaderboards)

<objective>
Close the functional gap surfaced in our WorkDo research between classic KPI appraisals (`Performance`) and WorkDo's gamified `Performance Indicator` add-on (dual-currency Team Points → XP conversion, manager monthly allocation budgets, badges/levels, and Global/Department Leaderboards), integrating it cleanly into Master HRMS's `hr-performance` routes and `/performance-indicator` page.

Purpose: Elevate employee recognition and continuous performance engagement without adding a separate siloed add-on.
Output: `PerformanceGamificationService`, `/gamification/*` routes on `hr-performance.routes.ts`, Vitest suite, and upgraded `/performance-indicator` UI.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- AGENTS.md
- server/src/routes/hr-performance.routes.ts
- CMS/src/app/(workspace)/performance-indicator/page.tsx
- docs/workdo-dash-saas-research/addons/hr/performance-indicator-dash-saas-add-on/Addon_Documentation.md
</context>

<tasks>

<task type="auto">
  <name>Create PerformanceGamificationService with Team Points budgets, anti-self-award, XP conversion, and Leaderboards</name>
  <files>server/src/services/performance-gamification.service.ts, server/src/services/__tests__/performance-gamification.test.ts</files>
  <action>
    1. Create `server/src/services/performance-gamification.service.ts` backed by tenant-scoped Prisma `setting` JSON ledger (group `performance_gamification`, zero destructive DB migrations, with graceful in-memory store support for tests) implementing:
       - `getBudgetConfig(tenantId)` / `updateBudgetConfig(tenantId, { monthlyTeamPointBudget, xpConversionRate, maxPointsPerAward, levelThresholds })`
       - `awardTeamPoints(tenantId, { fromEmployeeId, toEmployeeId, points, category, reason })`: rejects self-award (`fromEmployeeId === toEmployeeId`, HTTP 400), enforces `points > 0 && points <= maxPointsPerAward`, enforces sender's remaining monthly `monthlyTeamPointBudget` (HTTP 422 when exceeded), appends an immutable ledger transaction with timestamp, and increments recipient's `teamPointsBalance`.
       - `convertPointsToXp(tenantId, { employeeId, points })`: deducts `points` from `teamPointsBalance`, adds `points * xpConversionRate` to `xpTotal`, recomputes employee tier/level (`Bronze`, `Silver`, `Gold`, `Platinum`, `Apex`), and logs conversion transaction.
       - `getWallet(tenantId, employeeId)` and `getLeaderboard(tenantId, { departmentId?, period?, limit? })`: joins with active `Employee` metadata (name, department, designation) and ranks by `xpTotal` desc then `teamPointsBalance` desc.
    2. Write `server/src/services/__tests__/performance-gamification.test.ts` verifying: anti-self-award rejection, monthly budget enforcement, XP conversion math & level progression, cross-tenant ledger isolation, and deterministic leaderboard sorting.
    AVOID: Allowing negative point awards or mutating historical award ledger entries.
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/performance-gamification.test.ts && npm run typecheck:server</verify>
  <done>All gamification service tests pass and TypeScript check exits 0.</done>
</task>

<task type="auto">
  <name>Mount /gamification/* routes on hr-performance.routes.ts and wire Leaderboard UI in /performance-indicator</name>
  <files>server/src/routes/hr-performance.routes.ts, CMS/src/app/(workspace)/performance-indicator/page.tsx</files>
  <action>
    1. In `server/src/routes/hr-performance.routes.ts` (check its mount path in `server/src/index.ts` first so CMS calls the exact live route!), add authenticated tenant-scoped endpoints:
       - `GET /gamification/leaderboard`
       - `GET /gamification/wallet/:employeeId`
       - `GET /gamification/budget` and `PUT /gamification/budget` (admin gated)
       - `POST /gamification/award-points`
       - `POST /gamification/convert-xp`
    2. In `CMS/src/app/(workspace)/performance-indicator/page.tsx`, preserve all existing KPI indicator CRUD cleanly and add a clean segmented tab (`KPI Indicators` | `Team Points & XP Leaderboard`) displaying top-ranked employees, XP level badges, an "Award Team Points" Radix `<Dialog>`, and a "Convert Points → XP" action strictly conforming to `AGENTS.md` (`@/components/ui/*`, Phosphor/Lucide icons, zero raw emojis, safe unwraps `res?.data || res || {}`).
    AVOID: Breaking existing `/performance-indicator` KPI creation/listing flows or introducing raw emojis in badge labels.
  </action>
  <verify>npm run typecheck:server && npm run cms:typecheck</verify>
  <done>Both server and CMS typecheck pass with 0 errors and live gamification endpoints are wired.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/performance-gamification.test.ts` passes
- [ ] `npm run typecheck:server` and `npm run cms:typecheck` pass with 0 errors
- [ ] Anti-self-award and monthly point budget caps are empirically verified
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
