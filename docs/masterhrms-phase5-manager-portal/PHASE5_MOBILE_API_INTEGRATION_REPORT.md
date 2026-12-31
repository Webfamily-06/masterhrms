# Phase 5 — Mobile API Integration Report

## Files Modified (`mobile-app/`)

1. `mobile-app/utils/roles.ts` — Added `departmenthead`, `depthead`, `storemanager`, `operationsmanager`, and `projectmanager` exclusively to `MANAGER_ROLES` (NOT to `isHrUser`).
2. `mobile-app/utils/notification-deep-link.ts` — Mapped `/manager-hub`, `/me/team/hub`, `/me/approvals` → `/ess/manager-hub`; `/me/team` → `/ess/manager-hub?tab=team`; `/me/leave/team-calendar` → `/ess/leave`; `/me/performance` → `/ess/performance`; `/hr/approvals` → `canUseHrRoutes ? '/hr/approvals' : '/ess/manager-hub'`.
3. `mobile-app/services/hrms-api.ts` — Widened `TeamApprovalKind` to all 8 queues (`leave`, `regularization`, `profile_change`, `shift_swap`, `wfh`, `overtime`, `expense`, `encashment`); added `getTeamApprovalsBundle()`, `getMyTeamDashboard()`, `getMyTeamAttendance()`, `getMyTeamShifts()`, `bulkActionTeamApprovals()`, `actionTeamShiftSwap()`, `actionTeamWfh()`, `actionTeamOvertime()`, `actionTeamExpense()`; updated `actionTeamApproval()` to dispatch all queue kinds safely.
4. `mobile-app/components/ess/manager-and-parity-panels.tsx` — Fixed blocked `/hr/timesheets` CTA (switches non-HR managers to in-panel `attendance` tab; allows `/hr/timesheets` only when `isHrUser(activeUser)`); added 4 tabs (`Approvals`, `Attendance`, `Team`, `History`); added `Present Today` KPI; rendered `MASKED PII` badge & summary; added `platformApprovalsQ.isError` error/retry state; replaced raw `<TextInput>` with `<AppInput>`.
5. `mobile-app/services/push-notifications.ts` — Added `process.env.EXPO_PUBLIC_EAS_PROJECT_ID` fallback in `getEasProjectId()` (zero fake UUIDs) and exported `getPushConfigDiagnostics()`.

## Test Coverage

- `mobile-app/tests/phase5-manager-portal-mobile.test.mjs`: **5/5 passed**.
- Full mobile suite (`npm --prefix mobile-app test`): **180/182 passed** (2 pre-existing Phase 1 checks unchanged).
