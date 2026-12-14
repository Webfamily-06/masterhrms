# MASTERHRMS — Mobile Screen & Module Inventory

**Audit Date:** 2026-12-14  
**Inspected Directory:** `mobile-app/` (**109** route files under `mobile-app/app/`).

## Existing Screen Topology
- **Root & Auth Routes (8):** `app/index.tsx`, `app/onboarding.tsx`, `app/permissions.tsx`, `app/loading.tsx`, `app/offline.tsx`, `app/system-status.tsx`, `app/auth/{login,otp,forgot-password,biometric-unlock}.tsx` (plus `modal.tsx`, `+not-found.tsx`, `+html.tsx`).
- **Bottom Tabs (6 dirs / 13 files):** `(tabs)/home`, `(tabs)/attendance`, `(tabs)/requests`, `(tabs)/apps`, `(tabs)/profile`, `(tabs)/search`.
- **HR Dedicated Routes (27 files):** `app/hr/index.tsx`, `app/hr/[module].tsx` (0 dynamic panels), `app/hr/employees/[id].tsx`, `app/hr/organization/org-chart.tsx`, `app/hr/settings/roles.tsx`, `app/hr/timesheets.tsx`, + 22 screens under `app/hr/payroll/**`.
- **ESS Dynamic Route (2 files):** `app/ess/[module].tsx` (0 panels) & `app/ess/payslip/[id].tsx`.
- **Common & Enterprise Apps (11 files):** `app/apps/{calendar,chat,leads,projects,projects/[id],reminders,sales,tasks,ticket-detail,tickets,todo}.tsx`.
- **Chat & Calling Suite (12 files):** `app/chat/{index,[threadId],new-chat,create-group,forward,pre-call,preferences,power-tools,location-picker,media-preview,attachment-viewer,info/[threadId]}.tsx`.
- **Native Action Sheets / Modals (27 files):** `app/sheets/*.tsx`.
- **Talento Legacy/Analytics Helpers (2 files):** `app/talento/{attendance-status,[section]}.tsx`.

## Complete Screen File Index
1. `mobile-app/app/(tabs)/apps/index.tsx`
2. `mobile-app/app/(tabs)/apps/_layout.tsx`
3. `mobile-app/app/(tabs)/attendance/index.tsx`
4. `mobile-app/app/(tabs)/attendance/_layout.tsx`
5. `mobile-app/app/(tabs)/home/index.tsx`
6. `mobile-app/app/(tabs)/home/_layout.tsx`
7. `mobile-app/app/(tabs)/profile/index.tsx`
8. `mobile-app/app/(tabs)/profile/_layout.tsx`
9. `mobile-app/app/(tabs)/requests/index.tsx`
10. `mobile-app/app/(tabs)/requests/_layout.tsx`
11. `mobile-app/app/(tabs)/search/index.tsx`
12. `mobile-app/app/(tabs)/search/_layout.tsx`
13. `mobile-app/app/(tabs)/_layout.tsx`
14. `mobile-app/app/+html.tsx`
15. `mobile-app/app/+not-found.tsx`
16. `mobile-app/app/apps/calendar.tsx`
17. `mobile-app/app/apps/chat.tsx`
18. `mobile-app/app/apps/leads.tsx`
19. `mobile-app/app/apps/projects/[id].tsx`
20. `mobile-app/app/apps/projects.tsx`
21. `mobile-app/app/apps/reminders.tsx`
22. `mobile-app/app/apps/sales.tsx`
23. `mobile-app/app/apps/tasks.tsx`
24. `mobile-app/app/apps/ticket-detail.tsx`
25. `mobile-app/app/apps/tickets.tsx`
26. `mobile-app/app/apps/todo.tsx`
27. `mobile-app/app/auth/biometric-unlock.tsx`
28. `mobile-app/app/auth/forgot-password.tsx`
29. `mobile-app/app/auth/login.tsx`
30. `mobile-app/app/auth/otp.tsx`
31. `mobile-app/app/chat/attachment-viewer.tsx`
32. `mobile-app/app/chat/create-group.tsx`
33. `mobile-app/app/chat/forward.tsx`
34. `mobile-app/app/chat/index.tsx`
35. `mobile-app/app/chat/info/[threadId].tsx`
36. `mobile-app/app/chat/location-picker.tsx`
37. `mobile-app/app/chat/media-preview.tsx`
38. `mobile-app/app/chat/new-chat.tsx`
39. `mobile-app/app/chat/power-tools.tsx`
40. `mobile-app/app/chat/pre-call.tsx`
41. `mobile-app/app/chat/preferences.tsx`
42. `mobile-app/app/chat/[threadId].tsx`
43. `mobile-app/app/ess/payslip/[id].tsx`
44. `mobile-app/app/ess/[module].tsx`
45. `mobile-app/app/hr/employees/[id].tsx`
46. `mobile-app/app/hr/index.tsx`
47. `mobile-app/app/hr/organization/org-chart.tsx`
48. `mobile-app/app/hr/payroll/accounting.tsx`
49. `mobile-app/app/hr/payroll/approvals.tsx`
50. `mobile-app/app/hr/payroll/autopilot.tsx`
51. `mobile-app/app/hr/payroll/calendar.tsx`
52. `mobile-app/app/hr/payroll/contractors.tsx`
53. `mobile-app/app/hr/payroll/cost-allocation.tsx`
54. `mobile-app/app/hr/payroll/disbursements/index.tsx`
55. `mobile-app/app/hr/payroll/disbursements/routing.tsx`
56. `mobile-app/app/hr/payroll/disbursements/[id].tsx`
57. `mobile-app/app/hr/payroll/final-pay.tsx`
58. `mobile-app/app/hr/payroll/off-cycle.tsx`
59. `mobile-app/app/hr/payroll/payslips/index.tsx`
60. `mobile-app/app/hr/payroll/payslips/insights.tsx`
61. `mobile-app/app/hr/payroll/payslips/template.tsx`
62. `mobile-app/app/hr/payroll/runs/index.tsx`
63. `mobile-app/app/hr/payroll/runs/[id]/bridge.tsx`
64. `mobile-app/app/hr/payroll/runs/[id]/index.tsx`
65. `mobile-app/app/hr/payroll/shift-rules.tsx`
66. `mobile-app/app/hr/payroll/simulator.tsx`
67. `mobile-app/app/hr/payroll/statutory.tsx`
68. `mobile-app/app/hr/payroll/treasury.tsx`
69. `mobile-app/app/hr/payroll/variable-inputs.tsx`
70. `mobile-app/app/hr/settings/roles.tsx`
71. `mobile-app/app/hr/timesheets.tsx`
72. `mobile-app/app/hr/[module].tsx`
73. `mobile-app/app/index.tsx`
74. `mobile-app/app/loading.tsx`
75. `mobile-app/app/modal.tsx`
76. `mobile-app/app/offline.tsx`
77. `mobile-app/app/onboarding.tsx`
78. `mobile-app/app/permissions.tsx`
79. `mobile-app/app/sheets/add-employee.tsx`
80. `mobile-app/app/sheets/application-status.tsx`
81. `mobile-app/app/sheets/apply-leave.tsx`
82. `mobile-app/app/sheets/approval-confirm.tsx`
83. `mobile-app/app/sheets/bank-top-up.tsx`
84. `mobile-app/app/sheets/broadcast-popup.tsx`
85. `mobile-app/app/sheets/bug-report.tsx`
86. `mobile-app/app/sheets/calendar-event-detail.tsx`
87. `mobile-app/app/sheets/calendar-event-form.tsx`
88. `mobile-app/app/sheets/change-password.tsx`
89. `mobile-app/app/sheets/company-setup.tsx`
90. `mobile-app/app/sheets/confirm-action.tsx`
91. `mobile-app/app/sheets/create-lead.tsx`
92. `mobile-app/app/sheets/create-order.tsx`
93. `mobile-app/app/sheets/create-project.tsx`
94. `mobile-app/app/sheets/create-task.tsx`
95. `mobile-app/app/sheets/create-ticket.tsx`
96. `mobile-app/app/sheets/date-picker.tsx`
97. `mobile-app/app/sheets/hr-announcement.tsx`
98. `mobile-app/app/sheets/my-profile.tsx`
99. `mobile-app/app/sheets/profile-change-request.tsx`
100. `mobile-app/app/sheets/qr-badge.tsx`
101. `mobile-app/app/sheets/submit-claim.tsx`
102. `mobile-app/app/sheets/submit-regularization.tsx`
103. `mobile-app/app/sheets/task-detail.tsx`
104. `mobile-app/app/sheets/time-picker.tsx`
105. `mobile-app/app/sheets/workspace-config.tsx`
106. `mobile-app/app/system-status.tsx`
107. `mobile-app/app/talento/attendance-status.tsx`
108. `mobile-app/app/talento/[section].tsx`
109. `mobile-app/app/_layout.tsx`
