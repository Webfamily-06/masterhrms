# PHASE 4 — LEAVE MANAGEMENT QA REPORT (HR-03)

**Date:** 31 December 2026  
**Module Covered:** `HR-03` Leave Management (Policies, Balances, Dry-Run, Applications, Concurrency Locks, Approval/Rejection/Cancel/Reversal, Sandwich Rules, Encashment & Comp-Off)  
**Test Suites Executed:**
- `server/src/tests/phase4-hr03-hr05-leave-holidays.test.ts` — **23 / 23 PASS**
- `CMS/src/tests/phase4-hr03-hr05-leave-holidays.test.ts` — **3 / 3 PASS**
- `server/src/tests/phase4-cross-module-integration.test.ts` — **12 / 12 PASS**
- `tests/e2e/journey-3-attendance-leave.spec.ts` — **PASS**

## Findings Verified (8 / 8)

| Finding ID | Module | Severity | Description | Verification Status | Test Evidence |
|---|---|---|---|---|---|
| `P4-HR03-001` | HR-03 | **P0** | Non-atomic leave submission, pending edit & auto-approve race (missing SELECT FOR UPDATE row lock + in-transaction balance & overlap re-checks) | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-002` | HR-03 | **P0** | Past approved leave self-cancellation bypass on /hr/leave & legacy /leave routes (missing PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL guard) | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-003` | HR-03 | **P0** | Client-spoofable actualHoursWorked bypasses Comp-Off attendance & overtime verification | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-004` | HR-03 | **P1** | Cross-module Leave <-> Holiday <-> Weekly-Off 5-way desync (optional/RH holidays, branch/state filtering, hardcoded Sat/Sun, bridged sandwich attendance sync) | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-005` | HR-03 | **P1** | Optional/Restricted Holiday annual quota counts requests instead of summing requested days | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-006` | HR-03 | **P1** | Encashment & Comp-Off TOCTOU races, PayrollRun total inflation on reversal, CLARIFICATION_REQUESTED reservation omission, approvedDays > request.days & HR_ONLY manager bypass | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-007` | HR-03 | **P1** | Reversing rejected leave back to pending skips overlap/balance/Comp-Off/lock guards + hr-leave.routes.ts ledger pagination skip bug | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |
| `P4-HR03-008` | HR-03 | **P2** | Terminated/inactive employees not blocked in LeaveService.validateDryRun & legacy /api/leave + remark/comment alias handling | `VERIFIED` | PASS (Server: phase4-hr03-hr05 23/23 + cross-module 12/12; CMS: 3/3; E2E: phase4-hr-core 14/14) |

## Key Behavioral Proof Points
- **Atomic Concurrency Locking (`P4-HR03-001`):** `SELECT id FROM employees ... FOR UPDATE` inside `$transaction` guards `submitApplication`, `updatePendingApplication`, and `decideApplication` (including auto-approve) against double-spend and overlapping leave approvals.
- **Past Approved Leave Self-Cancellation Blocked (`P4-HR03-002`):** `PAST_APPROVED_LEAVE_REQUIRES_HR_REVERSAL` enforced across `LeaveService.cancelApplication`, `hr-leave.routes.ts`, and legacy `leave.routes.ts`.
- **Server-Evidenced Comp-Off (`P4-HR03-003`):** Client-supplied `actualHoursWorked` stripped on self-service routes; hours derived strictly from verified Attendance / approved OvertimeRequest evidence.
- **Encashment & Comp-Off Atomicity (`P4-HR03-006`):** Reversing a `PAYROLL_PROCESSING` encashment decrements parent draft `payrollRun.totalAmount` and `totalNet`; `CLARIFICATION_REQUESTED` reserved from available balance; `approvedDays > request.days` blocked; `HR_ONLY` manager bypass blocked `403`.
