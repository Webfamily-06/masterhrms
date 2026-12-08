---
phase: 2
plan: 3
wave: 1
depends_on: []
files_modified:
  - server/src/routes/timesheets.routes.ts
  - server/src/services/team-workload.service.ts
  - server/src/routes/team-workload.routes.ts
  - server/src/cron/biometric-sync.ts
  - server/src/services/__tests__/workforce-time-workload.test.ts
autonomous: true
user_setup: []

must_haves:
  truths:
    - "Timesheets support formal period locking (POST /lock-period) preventing post-payroll edits/deletes on locked rows and exposing GET /payroll-summary with regular vs overtime breakdown"
    - "TeamWorkloadService computes leave-adjusted daily Mon-Sun weekday capacity matrices, flags overtime (>100% utilization), and returns automated rebalancing recommendations"
    - "Biometric auto-sync validates tenant-configured external ZKBioTime/ZKTeco API URLs through assertSafeOutboundUrl (allowing configured private LAN hardware only when explicitly whitelisted as local LAN biometric gateway while blocking cloud metadata/loopback SSRF)"
  artifacts:
    - "server/src/routes/timesheets.routes.ts exposes POST /lock-period and GET /payroll-summary and guards locked rows from edits/deletes"
    - "server/src/services/team-workload.service.ts exports getWeekdayCapacityMatrix and getRebalancingSuggestions"
    - "server/src/routes/team-workload.routes.ts exposes GET /matrix and GET /rebalance"
    - "server/src/cron/biometric-sync.ts enforces SSRF metadata/loopback protection and returns structured sync telemetry"
    - "server/src/services/__tests__/workforce-time-workload.test.ts passes under vitest"
  key_links:
    - "biometric-sync.ts uses SsrfGuardService IP classification from Plan 1.1"
    - "team-workload.routes.ts wires /matrix and /rebalance to TeamWorkloadService"
---

# Plan 2.3: Workforce Time Locking, Weekday Workload Matrix & Biometric Sync Hardening

<objective>
Upgrade Master HRMS's Workforce Time & Attendance suite (`timesheets.routes.ts`, `team-workload.service.ts`, `team-workload.routes.ts`, `biometric-sync.ts`) to close the exact operational gaps identified in WorkDo's `Timesheet`, `Team Workload`, `Rotas`, and `Biometric Attendance` research: formal timesheet payroll period locks, overtime splitting, leave-adjusted Mon–Sun weekday capacity matrices with rebalancing suggestions, and SSRF-hardened biometric device sync telemetry.

Purpose: Prevent post-payroll timesheet tampering, surface accurate weekday employee over-allocation (factoring approved leaves!), and harden hardware sync endpoints.
Output: Upgraded Timesheet, Team Workload, and Biometric Sync services/routes + passing Vitest suite.
</objective>

<context>
Load for context:
- .gsd/SPEC.md
- server/src/routes/timesheets.routes.ts
- server/src/services/team-workload.service.ts
- server/src/routes/team-workload.routes.ts
- server/src/cron/biometric-sync.ts
- server/src/services/security/ssrf-guard.service.ts
- docs/workdo-dash-saas-research/addons/hr/team-workload-dash-saas-add-on/Addon_Documentation.md
- docs/workdo-dash-saas-research/addons/hr/biometric-attendance-dash-saas-add-on/Addon_Documentation.md
</context>

<tasks>

<task type="auto">
  <name>Add Timesheet payroll period lock, overtime summary, and guard locked rows from mutation</name>
  <files>server/src/routes/timesheets.routes.ts</files>
  <action>
    Read `server/src/routes/timesheets.routes.ts` completely first, then enhance it cleanly:
    1. Add `POST /lock-period` (admin/manager gated) accepting `{ startDate, endDate, employeeIds? }` that marks all `approved` timesheets in that date window for `tenantId` as `status: "locked"` (or persists period lock metadata cleanly), returning `{ lockedCount, startDate, endDate }`.
    2. Guard `PUT /:id/approve`, `PUT /:id/reject`, and `DELETE /:id` so any timesheet with `status === "locked"` returns HTTP `409 Conflict` (`"Timesheet is locked for payroll and cannot be modified."`).
    3. Add `GET /payroll-summary` accepting `?startDate=&endDate=&dailyStandardHours=8` aggregating per-employee `totalHours`, `regularHours`, `overtimeHours` (hours above `dailyStandardHours` per day), `approvedCount`, `lockedCount`, and `pendingCount`.
    AVOID: Breaking existing `GET /`, `POST /`, `PUT /:id/approve`, `PUT /:id/reject`, or `DELETE /:id` contracts for non-locked entries.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>Timesheet period lock, conflict guard, and payroll overtime summary endpoints compile cleanly.</done>
</task>

<task type="auto">
  <name>Upgrade TeamWorkloadService with Mon–Sun leave-adjusted weekday capacity matrix & rebalancing suggestions</name>
  <files>server/src/services/team-workload.service.ts, server/src/routes/team-workload.routes.ts</files>
  <action>
    1. Extend `TeamWorkloadService` (keeping `getWorkloadSummary` and `getEmployeeWorkload` 100% backward-compatible):
       - Add `getWeekdayCapacityMatrix(tenantId, { weekStartDate, departmentId?, standardDailyHours = 8 })`: queries active employees, approved `LeaveRequest` overlaps in that 7-day Mon–Sun window, `Timesheet` entries, and open `ProjectTask` assignments; computes per-day (`mon`..`sun`) `{ allocatedHours, availableHours, onLeave, isOvertime }` where leave days reduce `availableHours` to `0` and weekdays default to `standardDailyHours` (Sat/Sun `0`), producing weekly `utilizationRate` and `overAllocated` flags.
       - Add `getRebalancingSuggestions(tenantId, options)`: identifies overloaded employees (`utilizationRate > 100%`) and underutilized peers (`utilizationRate < 75%`) in the same department, returning concrete transfer candidate pairs `{ fromEmployeeId, toEmployeeId, suggestedHoursToShift, department }`.
    2. Expose `GET /matrix` and `GET /rebalance` in `server/src/routes/team-workload.routes.ts`.
    AVOID: Hardcoding 40h capacity when an employee has approved leave days during that week.
  </action>
  <verify>npm run typecheck:server</verify>
  <done>TeamWorkloadService and routes compile cleanly with leave-adjusted Mon-Sun matrix and rebalancing API.</done>
</task>

<task type="auto">
  <name>Harden biometric-sync.ts with metadata/loopback SSRF guard + sync telemetry and add Vitest test suite</name>
  <files>server/src/cron/biometric-sync.ts, server/src/services/__tests__/workforce-time-workload.test.ts</files>
  <action>
    1. Inspect `server/src/cron/biometric-sync.ts` completely, add a safe target validator `validateBiometricDeviceEndpoint(rawHostOrUrl)` leveraging `server/src/services/security/ssrf-guard.service.ts` that ALWAYS blocks cloud metadata (`169.254.169.254`), loopback (`127.0.0.1`, `::1`), and non-TCP/HTTP schemes while permitting explicitly configured on-premise LAN biometric device IPs (e.g., ZKTeco `192.168.x.x` / `10.x.x.x` on ports 4370/80/443/8080 when marked as LAN hardware), and return a structured telemetry summary (`{ totalDevices, syncedDevices, failedDevices, skippedUnsafeDevices, punchesIngested, durationMs }`) compatible with `ManagedSchedulerService` `summaryJson`.
    2. Write `server/src/services/__tests__/workforce-time-workload.test.ts` testing: (a) Timesheet lock guard blocking edit/delete on locked rows (HTTP 409) & overtime math, (b) TeamWorkload leave-adjusted Mon–Sun matrix reducing capacity on leave days & computing rebalancing pairs, (c) Biometric endpoint validator blocking `169.254.169.254` & `127.0.0.1` while permitting valid LAN ZKTeco hardware IP.
    AVOID: Breaking real local ZKTeco LAN devices on RFC-1918 subnets (explicitly allow RFC-1918 ONLY for LAN biometric hardware while hard-blocking loopback `127.0.0.0/8`, `::1`, and link-local cloud metadata `169.254.0.0/16`!).
  </action>
  <verify>npm --prefix server run test -- src/services/__tests__/workforce-time-workload.test.ts && npm run typecheck:server</verify>
  <done>All workforce time, workload, and biometric security tests pass and `typecheck:server` exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix server run test -- src/services/__tests__/workforce-time-workload.test.ts` passes
- [ ] `npm run typecheck:server` exits 0
- [ ] Locked timesheets reject edits/deletes with 409, workload adjusts capacity for leave days, and biometric sync blocks loopback/IMDS SSRF
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
