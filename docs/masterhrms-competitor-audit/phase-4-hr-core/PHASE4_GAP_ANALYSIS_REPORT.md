# Phase 4 — HR Core Modules Wave 1 Gap Analysis Report

**Date:** 2026-12-31  
**Scope:** HR-01 through HR-09 (Website `CMS/`, Backend/API `server/`, Mobile `mobile-app/`)  
**Discovery Baseline:** `230` HR App Router pages (+ `4` re-exported report routes), `55` backend HR routers (`1,291` mounted endpoints), `45` HR domain services, `129` Prisma models (`121` directly tenant-scoped), `131` extracted RBAC permission codes.

## Executive Findings Summary

| Category | P0 (Critical) | P1 (High) | P2 (Medium) | P3 (Low) | Total |
|---|---:|---:|---:|---:|---:|
| **Phase 4 Executable Findings (HR-01..HR-09)** | **19** | **45** | **11** | **2** | **77** |
| Carried-Forward External / DB Gates (`P4-DEP-001..005`) | 1 | 2 | 2 | 0 | 5 |
| **Grand Total Tracked Items** | **20** | **47** | **13** | **2** | **82** |

## Module Breakdown

| Module ID | Module Name | P0 | P1 | P2 | P3 | Total | Execution Cluster |
|---|---|---:|---:|---:|---:|---:|---|
| HR-01 | Employee Lifecycle Management | 1 | 6 | 3 | 1 | 11 | Cluster A |
| HR-02 | Attendance Management | 6 | 7 | 1 | 0 | 14 | Cluster B |
| HR-03 | Leave Management | 3 | 4 | 1 | 0 | 8 | Cluster C |
| HR-04 | Shift & Work Schedule Management | 1 | 1 | 1 | 0 | 3 | Cluster B |
| HR-05 | Holiday & Calendar Management | 0 | 2 | 1 | 0 | 3 | Cluster C |
| HR-06 | HR Policy & Document Management | 1 | 6 | 0 | 0 | 7 | Cluster D |
| HR-07 | Employee Requests & HR Approvals | 1 | 4 | 0 | 0 | 5 | Cluster A |
| HR-08 | HR Reports & Operational Analytics | 1 | 5 | 1 | 0 | 7 | Cluster D |
| HR-09 | HR Configuration, System ID & Mobile HR Core Integration | 5 | 10 | 3 | 1 | 19 | Cluster A (Web Config) + Cluster E (Mobile) |

## Critical (P0) Risk Clusters Discovered

1. **Approval & Privilege Escalation (`P4-HR07-001`, `P4-HR01-001`):** `WorkflowService` endpoints permit arbitrary self-approval/cross-user approval with zero approver-role verification; Employee bulk import spreads raw rows allowing admin role mass-assignment and bypassing seat quotas.
2. **Multi-Tenant & Horizontal Data Exposure (`P4-HR02-001`, `P4-HR02-005`):** `AttendanceAutomationService.getJobExecutions()` leaks `ATTN_*` cron logs across all tenants; Suite attendance matrix & breaks lack RBAC, and HR attendance endpoints expose all employees to team managers.
3. **Biometric, IP & QR Security Bypasses (`P4-HR02-002`, `P4-HR02-003`):** IP/QR enforcement queries nonexistent Prisma models/fields (100% bypassed even in `BLOCK` mode) plus colon-vs-dot QR format mismatch; `face-kiosk:` prefix bypasses production biometric verification before the `NODE_ENV === "production"` guard.
4. **Data Corruption & Payroll Accuracy (`P4-HR02-004`, `P4-HR02-006`, `P4-HR04-001`):** `take: 500` truncates monthly attendance matrices marking present employees absent; `PayrollAttendanceService` docks weekends and public holidays as LOP; HR shift-swap approval is a fake no-op and double-approval swaps rosters back.
5. **Leave Concurrency, Self-Cancellation & Comp-Off Spoofing (`P4-HR03-001`, `P4-HR03-002`, `P4-HR03-003`):** Non-atomic leave submit/edit/auto-approve races allow double-spend & overlaps; past approved leaves can be self-cancelled on `/hr/leave` & `/leave`; client-supplied `actualHoursWorked` spoofs Comp-Off verification.
6. **Document Access & Authenticated Report Exports (`P4-HR06-001`, `P4-HR08-001`):** Employees get `403` downloading their own Relieving Letters; Smart Reports CSV/JSON exports omit `credentials: "include"` failing with `401`.
7. **Mobile Offline Data Loss & Hard Crashes (`P4-HR09-003..007`):** Mobile Offline Punch Sync V2 never writes to the core `Attendance` table; reconnect auto-sync wipes retryable/concurrent punches; break field mismatch traps employees permanently on break; raw base64 `dataUrl` exceeds `VarChar(500)` causing HTTP 500; ESS shift swap always fails HTTP 400.

## Execution Plan (Disjoint Clusters — Zero File Overlap)

- **Cluster A (`HR-01`, `HR-07`, `HR-09` Web Config):** 18 findings across lifecycle, employees, approvals, workflow outbox, profile changes, System ID & HR settings.
- **Cluster B (`HR-02`, `HR-04`):** 17 findings across attendance, IP/QR/smart biometrics, payroll LOP, regularizations, WFH/OT, automation/reconcile, shifts/rosters/swaps, timesheets & field ops.
- **Cluster C (`HR-03`, `HR-05`):** 11 findings across leave concurrency/locks, past-leave guard, Comp-Off/encashment, holiday/weekly-off alignment & holiday management.
- **Cluster D (`HR-06`, `HR-08`):** 14 findings across documents/letters/acknowledgements/expiry/compliance & HR reports/Smart Reports/HR dashboard/CSV safety.
- **Cluster E (`HR-09` Mobile Integration):** 17 findings across `mobile-app/**` and dedicated mobile backend endpoints (`mobile-superapp`, `me-attendance`, `employee-self-service`, `me-lifecycle`).
