# CB-5 Query Exceptions Register (FIX-069)

**Date:** 2026-12-29
**Total Documented Intentional Exceptions Across `server/src/routes/`:** `347`
**Policy:** Complete-dataset queries for payroll calculation engines, pre-payroll checklists, statutory compliance exports/registers (EPF/ESIC/24Q/Form 16/Form 138/Bonus Act), accounting ledgers/trial balances, dashboard/analytics KPI aggregations, transactional mutation cascades, RBAC/hierarchy builders, and parent-bounded relational `IN:` hydrations are **never** silently truncated with arbitrary `take:` limits. Every exception is annotated in-code with `// @bounded-exception: <category> — <rationale>` and explicitly tracked by `server/src/lib/security-ci-scanners.ts`.

## Exception Summary by Category

| Exception Category | Count | Safety Rationale |
|---|---:|---|
| `dashboard-analytics-aggregation` | 100 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `mutation-batch-or-cascade` | 86 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `internal-service-helper` | 55 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `export-report-statutory` | 40 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `relational-batch-hydration` | 19 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `rbac-config-or-hierarchy` | 12 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `payroll-financial-aggregation` | 11 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `payroll-calculation-helper` | 10 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `internal-get-helper` | 8 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `chat-batch-hydration` | 5 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |
| `financial-summary-aggregation` | 1 | Truncation would corrupt financial, statutory, KPI, transactional, or relational completeness |

## Complete Line-Level Exception Ledger

| # | File | Line | Model | Justification |
|---:|---|---:|---|---|
| 1 | `server/src/routes/accounting.routes.ts` | 81 | `chartOfAccount` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /dashboard (chartOfAccount) totals |
| 2 | `server/src/routes/accounting.routes.ts` | 703 | `chartOfAccount` | export-report-statutory — Complete dataset required for GET /reports/financial-statements (chartOfAccount) export/statutory accuracy |
| 3 | `server/src/routes/accounting.routes.ts` | 765 | `sale` | export-report-statutory — Complete dataset required for GET /reports/aging (sale) export/statutory accuracy |
| 4 | `server/src/routes/accounting.routes.ts` | 838 | `purchase` | export-report-statutory — Complete dataset required for GET /reports/aging (purchase) export/statutory accuracy |
| 5 | `server/src/routes/accounting.routes.ts` | 948 | `chartOfAccount` | export-report-statutory — Complete dataset required for GET /reports/trial-balance (chartOfAccount) export/statutory accuracy |
| 6 | `server/src/routes/accounting.routes.ts` | 1026 | `journalItem` | export-report-statutory — Complete dataset required for GET /reports/comparative-pnl (journalItem) export/statutory accuracy |
| 7 | `server/src/routes/accounting.routes.ts` | 1040 | `journalItem` | export-report-statutory — Complete dataset required for GET /reports/comparative-pnl (journalItem) export/statutory accuracy |
| 8 | `server/src/routes/accounting.routes.ts` | 1146 | `journalItem` | export-report-statutory — Complete dataset required for GET /reports/ledger/:accountId (journalItem) export/statutory accuracy |
| 9 | `server/src/routes/addons.routes.ts` | 203 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /entitlements integrity |
| 10 | `server/src/routes/addons.routes.ts` | 493 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /purchased integrity |
| 11 | `server/src/routes/addons.routes.ts` | 503 | `addon` | relational-batch-hydration — Relational IN-clause hydration for addon in GET /purchased is bounded by parent ID set |
| 12 | `server/src/routes/adjustments.routes.ts` | 267 | `product` | mutation-batch-or-cascade — Internal POST / (product) requires complete scoped set for transactional/business integrity |
| 13 | `server/src/routes/announcements.routes.ts` | 125 | `employee` | internal-service-helper — Internal FN getEligibleEmployees (employee) requires complete scoped set for transactional/business integrity |
| 14 | `server/src/routes/announcements.routes.ts` | 160 | `profile` | internal-service-helper — Internal FN notifyEligibleEmployees (profile) requires complete scoped set for transactional/business integrity |
| 15 | `server/src/routes/announcements.routes.ts` | 173 | `profile` | internal-service-helper — Internal FN notifyEligibleEmployees (profile) requires complete scoped set for transactional/business integrity |
| 16 | `server/src/routes/announcements.routes.ts` | 586 | `announcement` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (announcement) totals |
| 17 | `server/src/routes/announcements.routes.ts` | 1083 | `announcement` | mutation-batch-or-cascade — Internal POST /bulk (announcement) requires complete scoped set for transactional/business integrity |
| 18 | `server/src/routes/announcements.routes.ts` | 1110 | `announcement` | mutation-batch-or-cascade — Internal POST /bulk (announcement) requires complete scoped set for transactional/business integrity |
| 19 | `server/src/routes/announcements.routes.ts` | 1137 | `announcement` | mutation-batch-or-cascade — Internal POST /bulk (announcement) requires complete scoped set for transactional/business integrity |
| 20 | `server/src/routes/appraisal-cycles.routes.ts` | 223 | `employee` | mutation-batch-or-cascade — Internal POST /cycles/:id/launch (employee) requires complete scoped set for transactional/business integrity |
| 21 | `server/src/routes/appraisal-cycles.routes.ts` | 286 | `appraisalParticipant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /cycles/:id/analytics (appraisalParticipant) totals |
| 22 | `server/src/routes/appraisal-cycles.routes.ts` | 473 | `appraisalParticipant` | mutation-batch-or-cascade — Internal POST /cycles/:id/publish (appraisalParticipant) requires complete scoped set for transactional/business integrity |
| 23 | `server/src/routes/appraisal-cycles.routes.ts` | 629 | `appraisalParticipant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalParticipant) totals |
| 24 | `server/src/routes/appraisal-cycles.routes.ts` | 641 | `appraisalPeerFeedback` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalPeerFeedback) totals |
| 25 | `server/src/routes/appraisal-cycles.routes.ts` | 654 | `appraisalParticipant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /my-overview (appraisalParticipant) totals |
| 26 | `server/src/routes/assets.routes.ts` | 1162 | `asset` | mutation-batch-or-cascade — Internal POST /disposals/:id/approve (asset) requires complete scoped set for transactional/business integrity |
| 27 | `server/src/routes/assets.routes.ts` | 1221 | `assetAssignment` | export-report-statutory — Complete dataset required for GET /reports (assetAssignment) export/statutory accuracy |
| 28 | `server/src/routes/assets.routes.ts` | 1231 | `assetAssignment` | export-report-statutory — Complete dataset required for GET /reports (assetAssignment) export/statutory accuracy |
| 29 | `server/src/routes/assets.routes.ts` | 1240 | `asset` | export-report-statutory — Complete dataset required for GET /reports (asset) export/statutory accuracy |
| 30 | `server/src/routes/attendance-verification.routes.ts` | 126 | `geofenceGroup` | mutation-batch-or-cascade — Internal POST /geofences/validate (geofenceGroup) requires complete scoped set for transactional/business integrity |
| 31 | `server/src/routes/attendance-verification.routes.ts` | 215 | `attendanceIpGroup` | mutation-batch-or-cascade — Internal POST /ip-groups/validate (attendanceIpGroup) requires complete scoped set for transactional/business integrity |
| 32 | `server/src/routes/attendance.routes.ts` | 166 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (employee) totals |
| 33 | `server/src/routes/attendance.routes.ts` | 210 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (attendance) totals |
| 34 | `server/src/routes/attendance.routes.ts` | 751 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (employee) totals |
| 35 | `server/src/routes/attendance.routes.ts` | 773 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (attendance) totals |
| 36 | `server/src/routes/attendance.routes.ts` | 789 | `leaveRequest` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (leaveRequest) totals |
| 37 | `server/src/routes/attendance.routes.ts` | 805 | `shiftRoster` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (shiftRoster) totals |
| 38 | `server/src/routes/attendance.routes.ts` | 928 | `employee` | export-report-statutory — Complete dataset required for GET /daily-report (employee) export/statutory accuracy |
| 39 | `server/src/routes/attendance.routes.ts` | 947 | `attendance` | export-report-statutory — Complete dataset required for GET /daily-report (attendance) export/statutory accuracy |
| 40 | `server/src/routes/attendance.routes.ts` | 993 | `attendance` | export-report-statutory — Complete dataset required for GET /daily-report (attendance) export/statutory accuracy |
| 41 | `server/src/routes/auth.routes.ts` | 2827 | `permission` | internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity |
| 42 | `server/src/routes/auth.routes.ts` | 2860 | `tenantAddon` | internal-service-helper — Internal FN resolveAuthMePayload (tenantAddon) requires complete scoped set for transactional/business integrity |
| 43 | `server/src/routes/auth.routes.ts` | 2887 | `addon` | internal-service-helper — Internal FN resolveAuthMePayload (addon) requires complete scoped set for transactional/business integrity |
| 44 | `server/src/routes/auth.routes.ts` | 2893 | `userPermissionOverride` | internal-service-helper — Internal FN resolveAuthMePayload (userPermissionOverride) requires complete scoped set for transactional/business integrity |
| 45 | `server/src/routes/auth.routes.ts` | 2969 | `permission` | internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity |
| 46 | `server/src/routes/auth.routes.ts` | 2989 | `permission` | internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity |
| 47 | `server/src/routes/batches.routes.ts` | 41 | `productBatch` | internal-service-helper — Internal FN deductFromFefoBatches (productBatch) requires complete scoped set for transactional/business integrity |
| 48 | `server/src/routes/billing.routes.ts` | 219 | `subscriptionPlan` | internal-get-helper — Helper-scoped subscriptionPlan query in GET /public-plans without direct request pagination scope |
| 49 | `server/src/routes/biometric.routes.ts` | 561 | `biometricDevice` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (biometricDevice) totals |
| 50 | `server/src/routes/biometric.routes.ts` | 1000 | `employee` | mutation-batch-or-cascade — Internal POST /devices/:id/apply-sync (employee) requires complete scoped set for transactional/business integrity |
| 51 | `server/src/routes/biometric.routes.ts` | 2097 | `biometricEmployeeMapping` | mutation-batch-or-cascade — Internal POST /device-sync-bundle (biometricEmployeeMapping) requires complete scoped set for transactional/business integrity |
| 52 | `server/src/routes/biometric.routes.ts` | 2102 | `employee` | mutation-batch-or-cascade — Internal POST /device-sync-bundle (employee) requires complete scoped set for transactional/business integrity |
| 53 | `server/src/routes/biometric.routes.ts` | 2175 | `biometricPunchLog` | mutation-batch-or-cascade — Internal POST /device-sync-bundle (biometricPunchLog) requires complete scoped set for transactional/business integrity |
| 54 | `server/src/routes/biometric.routes.ts` | 2624 | `biometricEmployeeMapping` | mutation-batch-or-cascade — Internal POST /reprocess-attendance (biometricEmployeeMapping) requires complete scoped set for transactional/business integrity |
| 55 | `server/src/routes/biometric.routes.ts` | 2629 | `employee` | mutation-batch-or-cascade — Internal POST /reprocess-attendance (employee) requires complete scoped set for transactional/business integrity |
| 56 | `server/src/routes/budgets.routes.ts` | 95 | `budgetPlan` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (budgetPlan) totals |
| 57 | `server/src/routes/calendar.routes.ts` | 1185 | `calendarEvent` | relational-batch-hydration — Relational IN-clause hydration for calendarEvent in GET /events is bounded by parent ID set |
| 58 | `server/src/routes/chat-extensions.routes.ts` | 669 | `chatMessage` | export-report-statutory — Complete dataset required for GET /conversations/:threadId/export (chatMessage) export/statutory accuracy |
| 59 | `server/src/routes/chat-extensions.routes.ts` | 872 | `profile` | relational-batch-hydration — Relational IN-clause hydration for profile in GET /upcoming-meetings is bounded by parent ID set |
| 60 | `server/src/routes/chat-extensions.routes.ts` | 1055 | `employee` | mutation-batch-or-cascade — Internal POST /schedule-meeting (employee) requires complete scoped set for transactional/business integrity |
| 61 | `server/src/routes/chat-extensions.routes.ts` | 1071 | `profile` | mutation-batch-or-cascade — Internal POST /schedule-meeting (profile) requires complete scoped set for transactional/business integrity |
| 62 | `server/src/routes/chat.routes.ts` | 234 | `chatReadReceipt` | chat-batch-hydration — Internal FN fetchThreadSummariesBatch (chatReadReceipt) requires complete scoped set for transactional/business integrity |
| 63 | `server/src/routes/chat.routes.ts` | 294 | `employee` | chat-batch-hydration — Internal FN resolveParticipantsBatch (employee) requires complete scoped set for transactional/business integrity |
| 64 | `server/src/routes/chat.routes.ts` | 314 | `profile` | chat-batch-hydration — Internal FN resolveParticipantsBatch (profile) requires complete scoped set for transactional/business integrity |
| 65 | `server/src/routes/chat.routes.ts` | 834 | `profile` | relational-batch-hydration — Relational IN-clause hydration for profile in GET /contacts is bounded by parent ID set |
| 66 | `server/src/routes/chat.routes.ts` | 2159 | `employee` | mutation-batch-or-cascade — Internal POST /hrms/groups/from-org (employee) requires complete scoped set for transactional/business integrity |
| 67 | `server/src/routes/chat.routes.ts` | 2172 | `employee` | mutation-batch-or-cascade — Internal POST /hrms/groups/from-org (employee) requires complete scoped set for transactional/business integrity |
| 68 | `server/src/routes/chat.routes.ts` | 2186 | `projectTask` | mutation-batch-or-cascade — Internal POST /hrms/groups/from-org (projectTask) requires complete scoped set for transactional/business integrity |
| 69 | `server/src/routes/chat.routes.ts` | 2201 | `employee` | mutation-batch-or-cascade — Internal POST /hrms/groups/from-org (employee) requires complete scoped set for transactional/business integrity |
| 70 | `server/src/routes/chat.routes.ts` | 2858 | `profile` | mutation-batch-or-cascade — Internal POST /groups/:id/members (profile) requires complete scoped set for transactional/business integrity |
| 71 | `server/src/routes/chat.routes.ts` | 3887 | `chatReadReceipt` | chat-batch-hydration — Internal FN handleGetThreadMessages (chatReadReceipt) requires complete scoped set for transactional/business integrity |
| 72 | `server/src/routes/chat.routes.ts` | 3891 | `profile` | chat-batch-hydration — Internal FN handleGetThreadMessages (profile) requires complete scoped set for transactional/business integrity |
| 73 | `server/src/routes/chat.routes.ts` | 5490 | `callHistoryRecord` | mutation-batch-or-cascade — Internal POST /calls/bulk-delete (callHistoryRecord) requires complete scoped set for transactional/business integrity |
| 74 | `server/src/routes/client.routes.ts` | 163 | `project` | relational-batch-hydration — Relational IN-clause hydration for project in GET /my-projects is bounded by parent ID set |
| 75 | `server/src/routes/clra-management.routes.ts` | 41 | `contractorAgency` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (contractorAgency) totals |
| 76 | `server/src/routes/clra-management.routes.ts` | 50 | `contractWorker` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (contractWorker) totals |
| 77 | `server/src/routes/clra-management.routes.ts` | 59 | `establishment` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (establishment) totals |
| 78 | `server/src/routes/cms.routes.ts` | 163 | `cmsPage` | internal-service-helper — Internal OTHER module (cmsPage) requires complete scoped set for transactional/business integrity |
| 79 | `server/src/routes/cms.routes.ts` | 170 | `tenantSubscription` | internal-service-helper — Internal OTHER module (tenantSubscription) requires complete scoped set for transactional/business integrity |
| 80 | `server/src/routes/cms.routes.ts` | 613 | `product` | internal-service-helper — Internal OTHER module (product) requires complete scoped set for transactional/business integrity |
| 81 | `server/src/routes/cms.routes.ts` | 675 | `warehouse` | internal-service-helper — Internal OTHER module (warehouse) requires complete scoped set for transactional/business integrity |
| 82 | `server/src/routes/cms.routes.ts` | 692 | `productCategory` | internal-service-helper — Internal OTHER module (productCategory) requires complete scoped set for transactional/business integrity |
| 83 | `server/src/routes/cms.routes.ts` | 706 | `addon` | internal-service-helper — Internal OTHER module (addon) requires complete scoped set for transactional/business integrity |
| 84 | `server/src/routes/cms.routes.ts` | 899 | `tenantAddon` | internal-service-helper — Internal OTHER module (tenantAddon) requires complete scoped set for transactional/business integrity |
| 85 | `server/src/routes/cms.routes.ts` | 1425 | `addon` | internal-get-helper — Helper-scoped addon query in GET /addons/categories without direct request pagination scope |
| 86 | `server/src/routes/common-flows.routes.ts` | 159 | `tenantModule` | rbac-config-or-hierarchy — Complete tenant-scoped tenantModule set required for GET /bootstrap integrity |
| 87 | `server/src/routes/common-flows.routes.ts` | 166 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /bootstrap integrity |
| 88 | `server/src/routes/common-flows.routes.ts` | 426 | `tenant` | internal-get-helper — Helper-scoped tenant query in GET / without direct request pagination scope |
| 89 | `server/src/routes/compensation-planning.routes.ts` | 68 | `compensationProposal` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN recalculateBudgetUtilization (compensationProposal) totals |
| 90 | `server/src/routes/compensation-planning.routes.ts` | 84 | `compensationProposal` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN recalculateBudgetUtilization (compensationProposal) totals |
| 91 | `server/src/routes/compensation-planning.routes.ts` | 237 | `appraisalParticipant` | mutation-batch-or-cascade — Internal POST /cycles/:id/initialize (appraisalParticipant) requires complete scoped set for transactional/business integrity |
| 92 | `server/src/routes/compensation-planning.routes.ts` | 638 | `compensationProposal` | mutation-batch-or-cascade — Internal POST /cycles/:id/apply (compensationProposal) requires complete scoped set for transactional/business integrity |
| 93 | `server/src/routes/compliance-control.routes.ts` | 397 | `statutoryRule` | mutation-batch-or-cascade — Internal POST /simulate (statutoryRule) requires complete scoped set for transactional/business integrity |
| 94 | `server/src/routes/compliance.routes.ts` | 396 | `payslip` | internal-service-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity |
| 95 | `server/src/routes/compliance.routes.ts` | 562 | `payslip` | internal-service-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity |
| 96 | `server/src/routes/crm.routes.ts` | 877 | `customer` | internal-service-helper — Internal OTHER module (customer) requires complete scoped set for transactional/business integrity |
| 97 | `server/src/routes/crm.routes.ts` | 883 | `crmContact` | internal-service-helper — Internal OTHER module (crmContact) requires complete scoped set for transactional/business integrity |
| 98 | `server/src/routes/crm.routes.ts` | 889 | `warehouse` | internal-service-helper — Internal OTHER module (warehouse) requires complete scoped set for transactional/business integrity |
| 99 | `server/src/routes/crm.routes.ts` | 895 | `product` | internal-service-helper — Internal OTHER module (product) requires complete scoped set for transactional/business integrity |
| 100 | `server/src/routes/crm.routes.ts` | 901 | `taxRate` | internal-service-helper — Internal OTHER module (taxRate) requires complete scoped set for transactional/business integrity |
| 101 | `server/src/routes/crm.routes.ts` | 1014 | `crmProposal` | internal-service-helper — Internal OTHER module (crmProposal) requires complete scoped set for transactional/business integrity |
| 102 | `server/src/routes/crm.routes.ts` | 2862 | `callHistoryRecord` | mutation-batch-or-cascade — Internal POST /calls/bulk-delete (callHistoryRecord) requires complete scoped set for transactional/business integrity |
| 103 | `server/src/routes/customers.routes.ts` | 123 | `sale` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /ar-summary (sale) totals |
| 104 | `server/src/routes/customers.routes.ts` | 257 | `salePayment` | relational-batch-hydration — Relational IN-clause hydration for salePayment in GET /:id/payments is bounded by parent ID set |
| 105 | `server/src/routes/dashboard.routes.ts` | 213 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm-hub (attendance) totals |
| 106 | `server/src/routes/dashboard.routes.ts` | 353 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals |
| 107 | `server/src/routes/dashboard.routes.ts` | 375 | `jobPosting` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (jobPosting) totals |
| 108 | `server/src/routes/dashboard.routes.ts` | 389 | `department` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (department) totals |
| 109 | `server/src/routes/dashboard.routes.ts` | 415 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals |
| 110 | `server/src/routes/dashboard.routes.ts` | 429 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hrm (attendance) totals |
| 111 | `server/src/routes/dashboard.routes.ts` | 665 | `sale` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /pos (sale) totals |
| 112 | `server/src/routes/dashboard.routes.ts` | 944 | `product` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (product) totals |
| 113 | `server/src/routes/dashboard.routes.ts` | 952 | `warehouse` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (warehouse) totals |
| 114 | `server/src/routes/dashboard.routes.ts` | 957 | `productCategory` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /inventory (productCategory) totals |
| 115 | `server/src/routes/dashboard.routes.ts` | 1166 | `expenseCategory` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /finance (expenseCategory) totals |
| 116 | `server/src/routes/dashboard.routes.ts` | 1590 | `jobPosting` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (jobPosting) totals |
| 117 | `server/src/routes/dashboard.routes.ts` | 1653 | `candidateOffer` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (candidateOffer) totals |
| 118 | `server/src/routes/dashboard.routes.ts` | 1660 | `department` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /recruitment (department) totals |
| 119 | `server/src/routes/dashboard.routes.ts` | 1983 | `employee` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employee) totals |
| 120 | `server/src/routes/dashboard.routes.ts` | 2023 | `employeeLoan` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employeeLoan) totals |
| 121 | `server/src/routes/dashboard.routes.ts` | 2038 | `employeeTaxDeclaration` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll (employeeTaxDeclaration) totals |
| 122 | `server/src/routes/dashboard.routes.ts` | 2592 | `tenantModule` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /tenant (tenantModule) totals |
| 123 | `server/src/routes/dashboard.routes.ts` | 2615 | `addon` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /tenant (addon) totals |
| 124 | `server/src/routes/document-types.routes.ts` | 18 | `employee` | internal-service-helper — Internal FN pushMissingDocumentAnnouncementIfNeeded (employee) requires complete scoped set for transactional/business integrity |
| 125 | `server/src/routes/document-types.routes.ts` | 25 | `companyDocument` | internal-service-helper — Internal FN pushMissingDocumentAnnouncementIfNeeded (companyDocument) requires complete scoped set for transactional/business integrity |
| 126 | `server/src/routes/documents.routes.ts` | 915 | `companyDocument` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (companyDocument) totals |
| 127 | `server/src/routes/employees.routes.ts` | 1212 | `employee` | mutation-batch-or-cascade — Internal POST /bulk-import (employee) requires complete scoped set for transactional/business integrity |
| 128 | `server/src/routes/employees.routes.ts` | 1269 | `department` | mutation-batch-or-cascade — Internal POST /bulk-import (department) requires complete scoped set for transactional/business integrity |
| 129 | `server/src/routes/engagement-suite.routes.ts` | 100 | `engagementSurvey` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (engagementSurvey) totals |
| 130 | `server/src/routes/engagement-suite.routes.ts` | 127 | `rewardCatalogItem` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (rewardCatalogItem) totals |
| 131 | `server/src/routes/engagement-suite.routes.ts` | 677 | `peerKudosTransaction` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hub (peerKudosTransaction) totals |
| 132 | `server/src/routes/engagement-suite.routes.ts` | 687 | `peerKudosTransaction` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /hub (peerKudosTransaction) totals |
| 133 | `server/src/routes/engagement-suite.routes.ts` | 920 | `peerKudosTransaction` | mutation-batch-or-cascade — Internal POST /kudos (peerKudosTransaction) requires complete scoped set for transactional/business integrity |
| 134 | `server/src/routes/engagement-suite.routes.ts` | 985 | `peerKudosTransaction` | mutation-batch-or-cascade — Internal POST /rewards/:itemId/redeem (peerKudosTransaction) requires complete scoped set for transactional/business integrity |
| 135 | `server/src/routes/engagement-suite.routes.ts` | 987 | `rewardRedemption` | mutation-batch-or-cascade — Internal POST /rewards/:itemId/redeem (rewardRedemption) requires complete scoped set for transactional/business integrity |
| 136 | `server/src/routes/exit-intelligence.routes.ts` | 46 | `exitIntelligenceRecord` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (exitIntelligenceRecord) totals |
| 137 | `server/src/routes/expenses.routes.ts` | 1077 | `expenseClaim` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (expenseClaim) totals |
| 138 | `server/src/routes/figma-suite.routes.ts` | 112 | `employee` | mutation-batch-or-cascade — Internal POST /sourcing/search (employee) requires complete scoped set for transactional/business integrity |
| 139 | `server/src/routes/figma-suite.routes.ts` | 1803 | `employee` | mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (employee) requires complete scoped set for transactional/business integrity |
| 140 | `server/src/routes/figma-suite.routes.ts` | 1805 | `branch` | mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (branch) requires complete scoped set for transactional/business integrity |
| 141 | `server/src/routes/figma-suite.routes.ts` | 1807 | `department` | mutation-batch-or-cascade — Internal POST /employees/import-mapped/dry-run (department) requires complete scoped set for transactional/business integrity |
| 142 | `server/src/routes/figma-suite.routes.ts` | 2171 | `employee` | mutation-batch-or-cascade — Internal POST /attendance/remind-missing (employee) requires complete scoped set for transactional/business integrity |
| 143 | `server/src/routes/figma-suite.routes.ts` | 2176 | `attendance` | mutation-batch-or-cascade — Internal POST /attendance/remind-missing (attendance) requires complete scoped set for transactional/business integrity |
| 144 | `server/src/routes/figma-suite.routes.ts` | 2404 | `payslip` | mutation-batch-or-cascade — Internal POST /payroll/runs/:id/exclude-offcycle (payslip) requires complete scoped set for transactional/business integrity |
| 145 | `server/src/routes/files.routes.ts` | 962 | `mediaFile` | mutation-batch-or-cascade — Internal POST /purge (mediaFile) requires complete scoped set for transactional/business integrity |
| 146 | `server/src/routes/forms.routes.ts` | 532 | `setting` | internal-service-helper — Internal FN resolvePublicFormByShareToken (setting) requires complete scoped set for transactional/business integrity |
| 147 | `server/src/routes/forms.routes.ts` | 801 | `customForm` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary/stats (customForm) totals |
| 148 | `server/src/routes/helpdesk.routes.ts` | 935 | `helpdeskTicket` | internal-service-helper — Internal OTHER module (helpdeskTicket) requires complete scoped set for transactional/business integrity |
| 149 | `server/src/routes/hr-dashboard.routes.ts` | 101 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (employee) totals |
| 150 | `server/src/routes/hr-dashboard.routes.ts` | 118 | `department` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (department) totals |
| 151 | `server/src/routes/hr-dashboard.routes.ts` | 123 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (attendance) totals |
| 152 | `server/src/routes/hr-dashboard.routes.ts` | 148 | `jobPosting` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (jobPosting) totals |
| 153 | `server/src/routes/hr-dashboard.routes.ts` | 153 | `trainingCourse` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET / (trainingCourse) totals |
| 154 | `server/src/routes/hr-employees.routes.ts` | 475 | `employee` | mutation-batch-or-cascade — Internal POST /bulk-status (employee) requires complete scoped set for transactional/business integrity |
| 155 | `server/src/routes/hr-employees.routes.ts` | 532 | `employee` | mutation-batch-or-cascade — Internal POST /bulk-delete (employee) requires complete scoped set for transactional/business integrity |
| 156 | `server/src/routes/hr-leave.routes.ts` | 158 | `user` | relational-batch-hydration — Relational IN-clause hydration for user in GET /applications is bounded by parent ID set |
| 157 | `server/src/routes/hr-leave.routes.ts` | 163 | `employee` | relational-batch-hydration — Relational IN-clause hydration for employee in GET /applications is bounded by parent ID set |
| 158 | `server/src/routes/hr-leave.routes.ts` | 247 | `holiday` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /applications/matrix (holiday) totals |
| 159 | `server/src/routes/hr-leave.routes.ts` | 256 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /applications/matrix (employee) totals |
| 160 | `server/src/routes/hr-leave.routes.ts` | 272 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /applications/matrix (employee) totals |
| 161 | `server/src/routes/hr-leave.routes.ts` | 284 | `leaveType` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /applications/matrix (leaveType) totals |
| 162 | `server/src/routes/hr-leave.routes.ts` | 289 | `leaveRequest` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /applications/matrix (leaveRequest) totals |
| 163 | `server/src/routes/hr-leave.routes.ts` | 1911 | `leaveRequest` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /calendar (leaveRequest) totals |
| 164 | `server/src/routes/hr-mail-templates.routes.ts` | 514 | `tenantMailTemplate` | internal-service-helper — Internal FN ensureDefaultTemplates (tenantMailTemplate) requires complete scoped set for transactional/business integrity |
| 165 | `server/src/routes/hr-meetings.routes.ts` | 1002 | `employee` | mutation-batch-or-cascade — Internal POST / (employee) requires complete scoped set for transactional/business integrity |
| 166 | `server/src/routes/hr-payroll.routes.ts` | 447 | `payrollRun` | mutation-batch-or-cascade — Internal POST /runs (payrollRun) requires complete scoped set for transactional/business integrity |
| 167 | `server/src/routes/hr-payroll.routes.ts` | 613 | `employee` | payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (employee) totals |
| 168 | `server/src/routes/hr-payroll.routes.ts` | 626 | `employeeSalaryAssignment` | payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (employeeSalaryAssignment) totals |
| 169 | `server/src/routes/hr-payroll.routes.ts` | 631 | `leaveRequest` | payroll-financial-aggregation — Full scoped aggregation required for accurate FN buildPrePayrollChecklist (leaveRequest) totals |
| 170 | `server/src/routes/hr-payroll.routes.ts` | 989 | `employeeSalaryAssignment` | payroll-financial-aggregation — Full scoped aggregation required for accurate FN executeUnifiedPayrollCalculation (employeeSalaryAssignment) totals |
| 171 | `server/src/routes/hr-payroll.routes.ts` | 2518 | `payslip` | mutation-batch-or-cascade — Internal DELETE /runs/:id (payslip) requires complete scoped set for transactional/business integrity |
| 172 | `server/src/routes/hr-payroll.routes.ts` | 2549 | `bankDisbursementBatch` | mutation-batch-or-cascade — Internal DELETE /runs/:id (bankDisbursementBatch) requires complete scoped set for transactional/business integrity |
| 173 | `server/src/routes/hr-payroll.routes.ts` | 2994 | `payslip` | export-report-statutory — Complete dataset required for GET /payslips/export/excel (payslip) export/statutory accuracy |
| 174 | `server/src/routes/hr-payroll.routes.ts` | 3141 | `setting` | payroll-calculation-helper — Internal FN generatePayslipPdfBuffer (setting) requires complete scoped set for transactional/business integrity |
| 175 | `server/src/routes/hr-payroll.routes.ts` | 3726 | `payslip` | mutation-batch-or-cascade — Internal POST /payslips/bulk-publish (payslip) requires complete scoped set for transactional/business integrity |
| 176 | `server/src/routes/hr-payroll.routes.ts` | 4186 | `employeeSalaryItem` | payroll-calculation-helper — Internal OTHER module (employeeSalaryItem) requires complete scoped set for transactional/business integrity |
| 177 | `server/src/routes/hr-payroll.routes.ts` | 4438 | `salaryComponent` | payroll-calculation-helper — Internal OTHER module (salaryComponent) requires complete scoped set for transactional/business integrity |
| 178 | `server/src/routes/hr-payroll.routes.ts` | 4547 | `salaryComponent` | payroll-calculation-helper — Internal OTHER module (salaryComponent) requires complete scoped set for transactional/business integrity |
| 179 | `server/src/routes/hr-payroll.routes.ts` | 5342 | `payslip` | export-report-statutory — Complete dataset required for GET /forms/:code/download (payslip) export/statutory accuracy |
| 180 | `server/src/routes/hr-payroll.routes.ts` | 5521 | `employee` | export-report-statutory — Complete dataset required for GET /statutory-registers/:code (employee) export/statutory accuracy |
| 181 | `server/src/routes/hr-payroll.routes.ts` | 5540 | `payslip` | export-report-statutory — Complete dataset required for GET /statutory-registers/:code (payslip) export/statutory accuracy |
| 182 | `server/src/routes/hr-payroll.routes.ts` | 5591 | `employee` | export-report-statutory — Complete dataset required for GET /statutory-registers/:code/export (employee) export/statutory accuracy |
| 183 | `server/src/routes/hr-payroll.routes.ts` | 5618 | `payslip` | export-report-statutory — Complete dataset required for GET /statutory-registers/:code/export (payslip) export/statutory accuracy |
| 184 | `server/src/routes/hr-performance.routes.ts` | 1497 | `performanceIndicator` | mutation-batch-or-cascade — Internal POST /reviews/:id/conduct (performanceIndicator) requires complete scoped set for transactional/business integrity |
| 185 | `server/src/routes/hr-zoom-meetings.routes.ts` | 79 | `employee` | internal-service-helper — Internal FN buildEmployeeMap (employee) requires complete scoped set for transactional/business integrity |
| 186 | `server/src/routes/hrm-extensions.routes.ts` | 51 | `employee` | internal-service-helper — Internal FN resolveOvertimeCallerScope (employee) requires complete scoped set for transactional/business integrity |
| 187 | `server/src/routes/invoices.routes.ts` | 590 | `recurringInvoice` | financial-summary-aggregation — Full tenant active recurring invoice totals needed alongside paginated list |
| 188 | `server/src/routes/masterhrms-suite-bridges.routes.ts` | 78 | `attendance` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (attendance) totals |
| 189 | `server/src/routes/masterhrms-suite-bridges.routes.ts` | 93 | `leaveRequest` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (leaveRequest) totals |
| 190 | `server/src/routes/masterhrms-suite-bridges.routes.ts` | 103 | `holiday` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (holiday) totals |
| 191 | `server/src/routes/masterhrms-suite-bridges.routes.ts` | 108 | `department` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /attendance/matrix (department) totals |
| 192 | `server/src/routes/me-lifecycle.routes.ts` | 599 | `employee` | relational-batch-hydration — Relational IN-clause hydration for employee in GET /complaints is bounded by parent ID set |
| 193 | `server/src/routes/offboarding.routes.ts` | 227 | `asset` | mutation-batch-or-cascade — Internal PUT /exits/:id/clearance (asset) requires complete scoped set for transactional/business integrity |
| 194 | `server/src/routes/offboarding.routes.ts` | 551 | `employeeExit` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (employeeExit) totals |
| 195 | `server/src/routes/okr.routes.ts` | 169 | `okrObjective` | rbac-config-or-hierarchy — Complete tenant-scoped okrObjective set required for GET /tree integrity |
| 196 | `server/src/routes/paydesk-payroll.routes.ts` | 447 | `payslip` | mutation-batch-or-cascade — Internal POST /runs/:runId/remind-unopened (payslip) requires complete scoped set for transactional/business integrity |
| 197 | `server/src/routes/payroll.routes.ts` | 372 | `salaryComponent` | payroll-calculation-helper — Internal FN ensureSeedSalaryComponents (salaryComponent) requires complete scoped set for transactional/business integrity |
| 198 | `server/src/routes/payroll.routes.ts` | 1436 | `taxDeclarationProof` | mutation-batch-or-cascade — Internal PATCH /tax-declarations/:id/proofs/:proofId/status (taxDeclarationProof) requires complete scoped set for transactional/business integrity |
| 199 | `server/src/routes/payroll.routes.ts` | 1624 | `attendance` | payroll-calculation-helper — Internal OTHER module (attendance) requires complete scoped set for transactional/business integrity |
| 200 | `server/src/routes/payroll.routes.ts` | 1630 | `leaveRequest` | payroll-calculation-helper — Internal OTHER module (leaveRequest) requires complete scoped set for transactional/business integrity |
| 201 | `server/src/routes/payroll.routes.ts` | 1640 | `expenseClaim` | payroll-calculation-helper — Internal OTHER module (expenseClaim) requires complete scoped set for transactional/business integrity |
| 202 | `server/src/routes/payroll.routes.ts` | 1656 | `statutoryRule` | payroll-calculation-helper — Internal OTHER module (statutoryRule) requires complete scoped set for transactional/business integrity |
| 203 | `server/src/routes/payroll.routes.ts` | 1756 | `payslip` | payroll-calculation-helper — Internal OTHER module (payslip) requires complete scoped set for transactional/business integrity |
| 204 | `server/src/routes/payroll.routes.ts` | 2544 | `employee` | export-report-statutory — Complete dataset required for GET /statutory-forms/form138 (employee) export/statutory accuracy |
| 205 | `server/src/routes/payroll.routes.ts` | 2546 | `payslip` | export-report-statutory — Complete dataset required for GET /statutory-forms/form138 (payslip) export/statutory accuracy |
| 206 | `server/src/routes/payroll.routes.ts` | 2760 | `payslip` | export-report-statutory — Complete dataset required for GET /:id/export-bank (payslip) export/statutory accuracy |
| 207 | `server/src/routes/posh-compliance.routes.ts` | 75 | `poshIccMember` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (poshIccMember) totals |
| 208 | `server/src/routes/posh-compliance.routes.ts` | 77 | `poshComplaintCase` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (poshComplaintCase) totals |
| 209 | `server/src/routes/posh-compliance.routes.ts` | 83 | `statutoryCalendarTask` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (statutoryCalendarTask) totals |
| 210 | `server/src/routes/posh-compliance.routes.ts` | 89 | `establishment` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (establishment) totals |
| 211 | `server/src/routes/products.routes.ts` | 50 | `product` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (product) totals |
| 212 | `server/src/routes/products.routes.ts` | 117 | `product` | mutation-batch-or-cascade — Internal POST /bulk-price (product) requires complete scoped set for transactional/business integrity |
| 213 | `server/src/routes/products.routes.ts` | 561 | `productRetailMeta` | relational-batch-hydration — Relational IN-clause hydration for productRetailMeta in GET / is bounded by parent ID set |
| 214 | `server/src/routes/products.routes.ts` | 570 | `productVariant` | relational-batch-hydration — Relational IN-clause hydration for productVariant in GET / is bounded by parent ID set |
| 215 | `server/src/routes/projects-expansion.routes.ts` | 427 | `project` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (project) totals |
| 216 | `server/src/routes/projects-expansion.routes.ts` | 438 | `timesheet` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (timesheet) totals |
| 217 | `server/src/routes/projects-expansion.routes.ts` | 443 | `expenseClaim` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (expenseClaim) totals |
| 218 | `server/src/routes/projects-expansion.routes.ts` | 458 | `sale` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /portfolio/summary (sale) totals |
| 219 | `server/src/routes/projects-expansion.routes.ts` | 674 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (employee) totals |
| 220 | `server/src/routes/projects-expansion.routes.ts` | 690 | `projectTask` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (projectTask) totals |
| 221 | `server/src/routes/projects-expansion.routes.ts` | 711 | `timesheet` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (timesheet) totals |
| 222 | `server/src/routes/projects-expansion.routes.ts` | 720 | `leaveRequest` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (leaveRequest) totals |
| 223 | `server/src/routes/projects-expansion.routes.ts` | 730 | `holiday` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (holiday) totals |
| 224 | `server/src/routes/projects-expansion.routes.ts` | 735 | `project` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /workload/matrix (project) totals |
| 225 | `server/src/routes/projects-expansion.routes.ts` | 1749 | `projectTask` | mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity |
| 226 | `server/src/routes/projects-expansion.routes.ts` | 1775 | `projectTask` | mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity |
| 227 | `server/src/routes/projects-expansion.routes.ts` | 1829 | `projectTask` | mutation-batch-or-cascade — Internal POST /:id/tasks/bulk (projectTask) requires complete scoped set for transactional/business integrity |
| 228 | `server/src/routes/projects-workspace.routes.ts` | 453 | `projectMember` | internal-service-helper — Internal FN createNotification (projectMember) requires complete scoped set for transactional/business integrity |
| 229 | `server/src/routes/projects-workspace.routes.ts` | 1021 | `projectTask` | mutation-batch-or-cascade — Internal DELETE /:id/permanent (projectTask) requires complete scoped set for transactional/business integrity |
| 230 | `server/src/routes/projects-workspace.routes.ts` | 1023 | `projectMilestone` | mutation-batch-or-cascade — Internal DELETE /:id/permanent (projectMilestone) requires complete scoped set for transactional/business integrity |
| 231 | `server/src/routes/projects-workspace.routes.ts` | 1499 | `projectTask` | mutation-batch-or-cascade — Internal DELETE /:id/tasks/:taskId (projectTask) requires complete scoped set for transactional/business integrity |
| 232 | `server/src/routes/projects-workspace.routes.ts` | 2309 | `projectTask` | mutation-batch-or-cascade — Internal POST /:id/integrations/:providerKey/sync (projectTask) requires complete scoped set for transactional/business integrity |
| 233 | `server/src/routes/projects.routes.ts` | 563 | `projectTask` | mutation-batch-or-cascade — Internal DELETE /:id (projectTask) requires complete scoped set for transactional/business integrity |
| 234 | `server/src/routes/projects.routes.ts` | 565 | `projectMilestone` | mutation-batch-or-cascade — Internal DELETE /:id (projectMilestone) requires complete scoped set for transactional/business integrity |
| 235 | `server/src/routes/projects.routes.ts` | 1477 | `timesheet` | mutation-batch-or-cascade — Internal POST /:id/generate-invoice (timesheet) requires complete scoped set for transactional/business integrity |
| 236 | `server/src/routes/projects.routes.ts` | 1832 | `projectMember` | mutation-batch-or-cascade — Internal PATCH /:id/milestones/:mid (projectMember) requires complete scoped set for transactional/business integrity |
| 237 | `server/src/routes/projects.routes.ts` | 1855 | `projectMilestone` | mutation-batch-or-cascade — Internal PATCH /:id/milestones/:mid (projectMilestone) requires complete scoped set for transactional/business integrity |
| 238 | `server/src/routes/recruitment.routes.ts` | 900 | `jobPosting` | internal-service-helper — Internal FN listPublicJobsForTenant (jobPosting) requires complete scoped set for transactional/business integrity |
| 239 | `server/src/routes/recruitment.routes.ts` | 915 | `jobType` | internal-service-helper — Internal FN listPublicJobsForTenant (jobType) requires complete scoped set for transactional/business integrity |
| 240 | `server/src/routes/recruitment.routes.ts` | 921 | `jobLocation` | internal-service-helper — Internal FN listPublicJobsForTenant (jobLocation) requires complete scoped set for transactional/business integrity |
| 241 | `server/src/routes/recruitment.routes.ts` | 927 | `candidateSource` | internal-service-helper — Internal FN listPublicJobsForTenant (candidateSource) requires complete scoped set for transactional/business integrity |
| 242 | `server/src/routes/recruitment.routes.ts` | 944 | `setting` | internal-service-helper — Internal FN listPublicJobsForTenant (setting) requires complete scoped set for transactional/business integrity |
| 243 | `server/src/routes/returns.routes.ts` | 144 | `salesReturn` | mutation-batch-or-cascade — Internal POST /sales (salesReturn) requires complete scoped set for transactional/business integrity |
| 244 | `server/src/routes/returns.routes.ts` | 537 | `purchaseReturn` | mutation-batch-or-cascade — Internal POST /purchases (purchaseReturn) requires complete scoped set for transactional/business integrity |
| 245 | `server/src/routes/sales.routes.ts` | 129 | `saleRetailMeta` | relational-batch-hydration — Relational IN-clause hydration for saleRetailMeta in GET / is bounded by parent ID set |
| 246 | `server/src/routes/sales.routes.ts` | 605 | `product` | mutation-batch-or-cascade — Internal POST / (product) requires complete scoped set for transactional/business integrity |
| 247 | `server/src/routes/sales.routes.ts` | 607 | `productWarehouse` | mutation-batch-or-cascade — Internal POST / (productWarehouse) requires complete scoped set for transactional/business integrity |
| 248 | `server/src/routes/sales.routes.ts` | 1167 | `registerShift` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /register/history/overview (registerShift) totals |
| 249 | `server/src/routes/sales.routes.ts` | 1203 | `shiftRetailMeta` | relational-batch-hydration — Relational IN-clause hydration for shiftRetailMeta in GET /register/history is bounded by parent ID set |
| 250 | `server/src/routes/sales.routes.ts` | 1491 | `userPosPin` | mutation-batch-or-cascade — Internal POST /approvals/verify-override (userPosPin) requires complete scoped set for transactional/business integrity |
| 251 | `server/src/routes/sales.routes.ts` | 1626 | `sale` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /today-summary (sale) totals |
| 252 | `server/src/routes/shifts.routes.ts` | 358 | `employee` | mutation-batch-or-cascade — Internal POST /roster/bulk-assign (employee) requires complete scoped set for transactional/business integrity |
| 253 | `server/src/routes/shifts.routes.ts` | 778 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate POST /reconcile (employee) totals |
| 254 | `server/src/routes/smart-attendance.routes.ts` | 222 | `attendanceKioskDevice` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (attendanceKioskDevice) totals |
| 255 | `server/src/routes/smart-attendance.routes.ts` | 236 | `employeeFaceProfile` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (employeeFaceProfile) totals |
| 256 | `server/src/routes/smart-attendance.routes.ts` | 244 | `branch` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (branch) totals |
| 257 | `server/src/routes/statutory-returns.routes.ts` | 39 | `statutoryReturnFiling` | export-report-statutory — Complete dataset required for GET /filings (statutoryReturnFiling) export/statutory accuracy |
| 258 | `server/src/routes/stores.routes.ts` | 294 | `store` | mutation-batch-or-cascade — Internal PUT /users/:userId/access (store) requires complete scoped set for transactional/business integrity |
| 259 | `server/src/routes/super-broadcasts.routes.ts` | 331 | `tenantSubscription` | internal-service-helper — Internal FN dispatchBroadcastToAudience (tenantSubscription) requires complete scoped set for transactional/business integrity |
| 260 | `server/src/routes/super-broadcasts.routes.ts` | 338 | `tenant` | internal-service-helper — Internal FN dispatchBroadcastToAudience (tenant) requires complete scoped set for transactional/business integrity |
| 261 | `server/src/routes/super-broadcasts.routes.ts` | 355 | `userRole` | internal-service-helper — Internal FN dispatchBroadcastToAudience (userRole) requires complete scoped set for transactional/business integrity |
| 262 | `server/src/routes/super-broadcasts.routes.ts` | 360 | `profile` | internal-service-helper — Internal FN dispatchBroadcastToAudience (profile) requires complete scoped set for transactional/business integrity |
| 263 | `server/src/routes/super-insights.routes.ts` | 125 | `billingInvoice` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (billingInvoice) totals |
| 264 | `server/src/routes/super-insights.routes.ts` | 158 | `paymentGatewayTransaction` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (paymentGatewayTransaction) totals |
| 265 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 96 | `branch` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (branch) export/statutory accuracy |
| 266 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 112 | `department` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (department) export/statutory accuracy |
| 267 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 125 | `designation` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (designation) export/statutory accuracy |
| 268 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 138 | `employee` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (employee) export/statutory accuracy |
| 269 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 178 | `leaveRequest` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (leaveRequest) export/statutory accuracy |
| 270 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 198 | `payrollRun` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (payrollRun) export/statutory accuracy |
| 271 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 220 | `storedDocument` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (storedDocument) export/statutory accuracy |
| 272 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 235 | `companyDocument` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (companyDocument) export/statutory accuracy |
| 273 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 255 | `tenantAddon` | export-report-statutory — Complete dataset required for GET /tenants/:id/export (tenantAddon) export/statutory accuracy |
| 274 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 605 | `setting` | rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET /offboarding integrity |
| 275 | `server/src/routes/super-tenant-lifecycle.routes.ts` | 628 | `tenant` | relational-batch-hydration — Relational IN-clause hydration for tenant in GET /offboarding is bounded by parent ID set |
| 276 | `server/src/routes/super.routes.ts` | 666 | `tenant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /stats (tenant) totals |
| 277 | `server/src/routes/super.routes.ts` | 704 | `tenant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN getCompanyMetricsData (tenant) totals |
| 278 | `server/src/routes/super.routes.ts` | 720 | `tenantSubscription` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN getCompanyMetricsData (tenantSubscription) totals |
| 279 | `server/src/routes/super.routes.ts` | 1338 | `permission` | mutation-batch-or-cascade — Internal POST /tenants (permission) requires complete scoped set for transactional/business integrity |
| 280 | `server/src/routes/super.routes.ts` | 2026 | `profile` | mutation-batch-or-cascade — Internal DELETE /tenants/:id (profile) requires complete scoped set for transactional/business integrity |
| 281 | `server/src/routes/super.routes.ts` | 2028 | `userRole` | mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRole) requires complete scoped set for transactional/business integrity |
| 282 | `server/src/routes/super.routes.ts` | 2038 | `userRole` | mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRole) requires complete scoped set for transactional/business integrity |
| 283 | `server/src/routes/super.routes.ts` | 2046 | `userRoleAssignment` | mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRoleAssignment) requires complete scoped set for transactional/business integrity |
| 284 | `server/src/routes/super.routes.ts` | 2436 | `subscriptionPlan` | internal-get-helper — Helper-scoped subscriptionPlan query in GET /plans without direct request pagination scope |
| 285 | `server/src/routes/super.routes.ts` | 2896 | `coupon` | internal-get-helper — Helper-scoped coupon query in GET /coupons without direct request pagination scope |
| 286 | `server/src/routes/super.routes.ts` | 3849 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons integrity |
| 287 | `server/src/routes/super.routes.ts` | 4282 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons/integrations-status integrity |
| 288 | `server/src/routes/super.routes.ts` | 5735 | `tenantDomain` | internal-get-helper — Helper-scoped tenantDomain query in GET /domains without direct request pagination scope |
| 289 | `server/src/routes/super.routes.ts` | 6053 | `tenantSubscription` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /analytics/telemetry (tenantSubscription) totals |
| 290 | `server/src/routes/super.routes.ts` | 6970 | `tenant` | relational-batch-hydration — Relational IN-clause hydration for tenant in GET /audit-logs is bounded by parent ID set |
| 291 | `server/src/routes/super.routes.ts` | 6974 | `user` | relational-batch-hydration — Relational IN-clause hydration for user in GET /audit-logs is bounded by parent ID set |
| 292 | `server/src/routes/super.routes.ts` | 7103 | `tenantModule` | rbac-config-or-hierarchy — Complete tenant-scoped tenantModule set required for GET /core-modules integrity |
| 293 | `server/src/routes/suppliers.routes.ts` | 119 | `purchase` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /ap-summary (purchase) totals |
| 294 | `server/src/routes/tenant-onboarding.routes.ts` | 457 | `userRole` | mutation-batch-or-cascade — Internal POST /setup-password (userRole) requires complete scoped set for transactional/business integrity |
| 295 | `server/src/routes/tenant-productivity-oauth.routes.ts` | 673 | `addon` | internal-service-helper — Internal FN isTenantAddonEntitledForProvider (addon) requires complete scoped set for transactional/business integrity |
| 296 | `server/src/routes/tenant-productivity-oauth.routes.ts` | 685 | `tenantAddon` | internal-service-helper — Internal FN isTenantAddonEntitledForProvider (tenantAddon) requires complete scoped set for transactional/business integrity |
| 297 | `server/src/routes/tenant-productivity-oauth.routes.ts` | 1918 | `setting` | rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET / integrity |
| 298 | `server/src/routes/tenant-storage.routes.ts` | 198 | `fileTeam` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN computeFastTenantStorageSummary (fileTeam) totals |
| 299 | `server/src/routes/tenant-storage.routes.ts` | 303 | `storageQuota` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN computeFastTenantStorageSummary (storageQuota) totals |
| 300 | `server/src/routes/timesheets.routes.ts` | 622 | `timesheet` | mutation-batch-or-cascade — Internal POST /lock-period (timesheet) requires complete scoped set for transactional/business integrity |
| 301 | `server/src/routes/timesheets.routes.ts` | 795 | `timesheet` | payroll-financial-aggregation — Full scoped aggregation required for accurate GET /payroll-summary (timesheet) totals |
| 302 | `server/src/routes/training.routes.ts` | 395 | `courseEnrollment` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /summary (courseEnrollment) totals |
| 303 | `server/src/routes/transfers.routes.ts` | 29 | `stockTransfer` | relational-batch-hydration — Relational IN-clause hydration for stockTransfer in GET /in-transit is bounded by parent ID set |
| 304 | `server/src/routes/transfers.routes.ts` | 46 | `stockTransferLineProgress` | relational-batch-hydration — Relational IN-clause hydration for stockTransferLineProgress in GET /in-transit is bounded by parent ID set |
| 305 | `server/src/routes/transfers.routes.ts` | 148 | `stockTransferLineProgress` | relational-batch-hydration — Relational IN-clause hydration for stockTransferLineProgress in GET / is bounded by parent ID set |
| 306 | `server/src/routes/user-email-features.routes.ts` | 524 | `workspaceTodo` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (workspaceTodo) requires complete scoped set for transactional/business integrity |
| 307 | `server/src/routes/user-email-features.routes.ts` | 531 | `project` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (project) requires complete scoped set for transactional/business integrity |
| 308 | `server/src/routes/user-email-features.routes.ts` | 538 | `projectTask` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (projectTask) requires complete scoped set for transactional/business integrity |
| 309 | `server/src/routes/user-email-features.routes.ts` | 545 | `crmLead` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmLead) requires complete scoped set for transactional/business integrity |
| 310 | `server/src/routes/user-email-features.routes.ts` | 552 | `crmContact` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmContact) requires complete scoped set for transactional/business integrity |
| 311 | `server/src/routes/user-email-features.routes.ts` | 559 | `crmDeal` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (crmDeal) requires complete scoped set for transactional/business integrity |
| 312 | `server/src/routes/user-email-features.routes.ts` | 566 | `calendarEvent` | internal-service-helper — Internal FN hydrateEntityLinksForCaller (calendarEvent) requires complete scoped set for transactional/business integrity |
| 313 | `server/src/routes/user-email-features.routes.ts` | 775 | `userEmailLabel` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /:id/summary (userEmailLabel) totals |
| 314 | `server/src/routes/user-email-features.routes.ts` | 1692 | `userEmailSignature` | mutation-batch-or-cascade — Internal POST /:id/signatures/import-provider (userEmailSignature) requires complete scoped set for transactional/business integrity |
| 315 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 575 | `ewaDrawdownRequest` | payroll-financial-aggregation — Full single-employee monthly EWA drawdowns required for accurate wage cap |
| 316 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 660 | `ewaDrawdownRequest` | mutation-batch-or-cascade — Internal POST /drawdown (ewaDrawdownRequest) requires complete scoped set for transactional/business integrity |
| 317 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 740 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (employee) totals |
| 318 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 756 | `engagementSurveyResponse` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (engagementSurveyResponse) totals |
| 319 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 758 | `appraisalParticipant` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (appraisalParticipant) totals |
| 320 | `server/src/routes/wave3-talent-ewa-ai.routes.ts` | 776 | `employeeSalaryAssignment` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN buildLivePeopleAnalytics (employeeSalaryAssignment) totals |
| 321 | `server/src/routes/wave3-vernacular-integrations-plant.routes.ts` | 62 | `enterpriseIntegrationConfig` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (enterpriseIntegrationConfig) totals |
| 322 | `server/src/routes/wave3-vernacular-integrations-plant.routes.ts` | 322 | `branch` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /overview (branch) totals |
| 323 | `server/src/routes/wave4-approved-apis.routes.ts` | 256 | `reportDefinition` | export-report-statutory — Complete dataset required for GET /report-definitions (reportDefinition) export/statutory accuracy |
| 324 | `server/src/routes/wave4-approved-apis.routes.ts` | 394 | `roleTemplate` | internal-get-helper — Helper-scoped roleTemplate query in GET /role-templates without direct request pagination scope |
| 325 | `server/src/routes/wave4-approved-apis.routes.ts` | 401 | `roleTemplate` | internal-get-helper — Helper-scoped roleTemplate query in GET /role-templates without direct request pagination scope |
| 326 | `server/src/routes/webdav.routes.ts` | 36 | `userRole` | internal-service-helper — Internal FN resolveWebdavPrincipal (userRole) requires complete scoped set for transactional/business integrity |
| 327 | `server/src/routes/webdav.routes.ts` | 197 | `mediaFile` | internal-service-helper — Internal OTHER module (mediaFile) requires complete scoped set for transactional/business integrity |
| 328 | `server/src/routes/whatsapp-embedded-signup.routes.ts` | 23 | `tenantAddon` | internal-service-helper — Internal FN ensureTenantWhatsAppAddonEntitled (tenantAddon) requires complete scoped set for transactional/business integrity |
| 329 | `server/src/routes/workspace.routes.ts` | 1001 | `permission` | mutation-batch-or-cascade — Internal POST /roles (permission) requires complete scoped set for transactional/business integrity |
| 330 | `server/src/routes/workspace.routes.ts` | 1099 | `permission` | mutation-batch-or-cascade — Internal PUT /roles/:id (permission) requires complete scoped set for transactional/business integrity |
| 331 | `server/src/routes/workspace.routes.ts` | 1116 | `userRoleAssignment` | mutation-batch-or-cascade — Internal PUT /roles/:id (userRoleAssignment) requires complete scoped set for transactional/business integrity |
| 332 | `server/src/routes/workspace.routes.ts` | 1176 | `userRole` | mutation-batch-or-cascade — Internal POST /roles/:id/users (userRole) requires complete scoped set for transactional/business integrity |
| 333 | `server/src/routes/workspace.routes.ts` | 1398 | `permission` | mutation-batch-or-cascade — Internal PUT /users/:userId/permission-overrides (permission) requires complete scoped set for transactional/business integrity |
| 334 | `server/src/routes/workspace.routes.ts` | 1606 | `permission` | rbac-config-or-hierarchy — Complete tenant-scoped permission set required for GET /permissions integrity |
| 335 | `server/src/routes/workspace.routes.ts` | 3108 | `employee` | mutation-batch-or-cascade — Internal POST /google/sync-directory (employee) requires complete scoped set for transactional/business integrity |
| 336 | `server/src/routes/workspace.routes.ts` | 3647 | `profile` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (profile) totals |
| 337 | `server/src/routes/workspace.routes.ts` | 3652 | `employee` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (employee) totals |
| 338 | `server/src/routes/workspace.routes.ts` | 3660 | `tenantModule` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (tenantModule) totals |
| 339 | `server/src/routes/workspace.routes.ts` | 3662 | `tenantAddon` | dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (tenantAddon) totals |
| 340 | `server/src/routes/workspace.routes.ts` | 3830 | `tenantAddon` | rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /integrations/status integrity |
| 341 | `server/src/routes/workspace.routes.ts` | 4271 | `setting` | internal-service-helper — Internal FN loadTenantSystemSettings (setting) requires complete scoped set for transactional/business integrity |
| 342 | `server/src/routes/workspace.routes.ts` | 5203 | `branch` | export-report-statutory — Complete dataset required for GET /data-export (branch) export/statutory accuracy |
| 343 | `server/src/routes/workspace.routes.ts` | 5205 | `department` | export-report-statutory — Complete dataset required for GET /data-export (branch) export/statutory accuracy |
| 344 | `server/src/routes/workspace.routes.ts` | 5207 | `designation` | export-report-statutory — Complete dataset required for GET /data-export (designation) export/statutory accuracy |
| 345 | `server/src/routes/workspace.routes.ts` | 5209 | `employee` | export-report-statutory — Complete dataset required for GET /data-export (employee) export/statutory accuracy |
| 346 | `server/src/routes/workspace.routes.ts` | 5228 | `leaveType` | export-report-statutory — Complete dataset required for GET /data-export (leaveType) export/statutory accuracy |
| 347 | `server/src/routes/workspace.routes.ts` | 5230 | `holiday` | export-report-statutory — Complete dataset required for GET /data-export (holiday) export/statutory accuracy |
