---
phase: 2
plan: 3
status: completed
completed_at: 2026-12-08
---

# Plan 2.3 Summary — Workforce Time Locking, Weekday Workload Matrix & Biometric Sync Hardening

## What Was Implemented

1. **Timesheet Period Lock, 409 Conflict Guard & Payroll Overtime Summary** ([timesheets.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/timesheets.routes.ts))
   - Added `POST /lock-period` gated to HR/Admin/Manager roles (`403` for standard employees), transitioning tenant-scoped `approved` timesheets inside `{ startDate, endDate, employeeIds? }` to `status: "locked"` with lock metadata and returning `{ lockedCount, startDate, endDate, lockedBy, lockedAt }`.
   - Added HTTP `409 Conflict` guard (`"Timesheet is locked for payroll and cannot be modified."`, code `TIMESHEET_LOCKED`) to `PUT /:id/approve`, `PUT /:id/reject`, and `DELETE /:id` for any `locked` entry while preserving all non-locked contracts.
   - Added `GET /payroll-summary` (`?startDate=&endDate=&dailyStandardHours=8`) and exported pure helper `computeTimesheetPayrollSummary`, aggregating daily hours per employee into `totalHours`, `regularHours`, `overtimeHours` (excess above `dailyStandardHours` per calendar day), `approvedCount`, `lockedCount`, `pendingCount`, and `rejectedCount` (excluding rejected rows from hour totals).

2. **Leave-Adjusted Mon–Sun Capacity Matrix & Automated Rebalancing** ([team-workload.service.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/team-workload.service.ts), [team-workload.routes.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/routes/team-workload.routes.ts))
   - Extended `TeamWorkloadService` (keeping `getWorkloadSummary` and `getEmployeeWorkload` unchanged) with `getWeekdayCapacityMatrix(tenantId, { weekStartDate, departmentId?, standardDailyHours = 8 })`: normalizes to Mon–Sun ISO week bounds, queries active employees, approved overlapping `LeaveRequest` rows, `Timesheet` entries, and open `ProjectTask` assignments; deducts approved leave days to `availableHours: 0` (Sat/Sun `0`, other weekdays `standardDailyHours`), computes per-day `isOvertime`, and weekly `utilizationRate` + `overAllocated` flags (`>100%`).
   - Added `TeamWorkloadService.getRebalancingSuggestions(tenantId, options)` pairing overloaded employees (`utilizationRate > 100%`) with same-department underutilized peers (`utilizationRate < 75%` with positive available capacity) and returning `{ fromEmployeeId, toEmployeeId, suggestedHoursToShift, department }`.
   - Wired `GET /matrix` and `GET /rebalance` in `team-workload.routes.ts`.

3. **SSRF-Hardened Biometric Endpoint Validation & Scheduler Telemetry** ([biometric-sync.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/cron/biometric-sync.ts))
   - Added `validateBiometricDeviceEndpoint(rawHostOrUrl, options?)` backed by `SsrfGuardService.isBlockedIpAddress` and `SsrfGuardService.assertSafeOutboundUrl`.
   - Always blocks loopback (`127.0.0.0/8`, `::1`, `localhost`, decimal/hex/IPv4-mapped IPv6 forms), cloud IMDS / link-local (`169.254.0.0/16`, `fe80::/10`, `fd00:ec2::254`, `metadata.google.internal`), embedded credentials, disallowed ports, and non-TCP/HTTP(S) schemes (`file://`, `gopher://`, `ftp://`, `javascript:`), while explicitly permitting configured on-premise RFC-1918 LAN biometric hardware IPv4 endpoints (`10/8`, `172.16/12`, `192.168/16`) on allowed ports (`4370, 80, 443, 8080, 8081, 8443`).
   - Upgraded `runBiometricAutoSync()` to validate every device before dialing `pullAttendanceLogsFromZkDevice` and return structured `BiometricSyncTelemetry` (`{ totalDevices, syncedDevices, failedDevices, skippedUnsafeDevices, punchesIngested, durationMs }`) compatible with `ManagedSchedulerService` `summaryJson`.

4. **Automated Test Suite** ([workforce-time-workload.test.ts](file:///c:/Users/TSV%20Global%20Solutions/Documents/hrms/server/src/services/__tests__/workforce-time-workload.test.ts))
   - Added 7 comprehensive Vitest tests covering timesheet overtime splitting, RBAC-gated period locking, HTTP `409` locked-row guards, leave-adjusted weekday capacity + same-department rebalancing + Express routes, SSRF endpoint validation (IMDS, loopback, obfuscated IPs, bad schemes, DNS rebinding, valid LAN hardware), and `runBiometricAutoSync` telemetry.

## Verification Evidence

- `npm --prefix server run test -- src/services/__tests__/workforce-time-workload.test.ts`: **PASS** (`1 test file, 7/7 tests passed`, exit code `0`).
- `npm run typecheck:server`: **PASS** (`tsc -p tsconfig.json --noEmit`, exit code `0`).
- Files modified strictly limited to declared `files_modified` + `.gsd/phases/2/03-SUMMARY.md`; no `git add` or `git commit` executed.
