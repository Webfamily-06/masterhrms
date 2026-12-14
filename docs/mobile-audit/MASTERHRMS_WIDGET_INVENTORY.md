# MASTERHRMS — Widget Forensic Inventory

**Audit Date:** 2026-12-14  
**Method:** TypeScript Compiler AST traversal of every canonical HR (232) & Employee (106) page file and depth-2 imported components under `CMS/src/components/**`. Never conflates unique component definitions with per-page JSX instances.

## UI Inventory Summary
| Metric | HR Portal | Employee Portal | Shared / Deduplicated Total |
|---|---:|---:|---:|
| Unique reusable widgets | 64 | 45 | 70 |
| Widget instances across pages | 2599 | 1282 | 3847 |
| Unique Chart components / instances | 10 / 15 | 2 / 5 | 10 / 20 |
| Unique Table components / instances | 3 / 200 | 3 / 83 | 3 / 281 |

## Top Reusable Widgets Across HR & Employee Pages
| Widget Component | Category | Source | Unique Pages | Total Instances | Mobile Equivalent |
|---|---|---|---:|---:|---|
| `Badge` | Status Badge / Pill | `@/components/ui/badge` | 209 | 1149 | `components/ui/*` / Native Equivalent |
| `Select` | Search / Filter Control | `@/components/ui/select` | 148 | 665 | `components/ui/*` / Native Equivalent |
| `select` | Search / Filter Control | `JSX/Built-in` | 102 | 372 | `components/ui/*` / Native Equivalent |
| `StatCard` | KPI / Metric Card | `@/components/ui/stat-card` | 45 | 175 | `components/ui/*` / Native Equivalent |
| `table` | Data Table | `JSX/Built-in` | 129 | 173 | `components/ui/*` / Native Equivalent |
| `Avatar` | Profile / Avatar / ID | `@/components/ui/avatar` | 45 | 169 | `components/ui/*` / Native Equivalent |
| `Calendar` | Calendar Widget | `JSX/Built-in` | 88 | 155 | `components/ui/*` / Native Equivalent |
| `EmptyState` | Empty / Error / Loading State | `@/components/system-states/empty-state` | 103 | 139 | `components/ui/*` / Native Equivalent |
| `Table` | Data Table | `@/components/ui/table` | 89 | 106 | `components/ui/*` / Native Equivalent |
| `HzKpiCard` | KPI / Metric Card | `@/components/humanizen/hz-ui` | 23 | 104 | `components/ui/*` / Native Equivalent |
| `HzStatusPill` | Status Badge / Pill | `@/components/humanizen/hz-ui` | 24 | 98 | `components/ui/*` / Native Equivalent |
| `EmptyState` | Empty / Error / Loading State | `@/components/system-states` | 40 | 77 | `components/ui/*` / Native Equivalent |
| `Alert` | Empty / Error / Loading State | `@/components/ui/alert` | 37 | 70 | `components/ui/*` / Native Equivalent |
| `Filter` | Search / Filter Control | `JSX/Built-in` | 58 | 63 | `components/ui/*` / Native Equivalent |
| `DropdownMenu` | Quick Action / Button Toolbar | `@/components/ui/dropdown-menu` | 18 | 58 | `components/ui/*` / Native Equivalent |
| `HzEmptyState` | Empty / Error / Loading State | `@/components/humanizen/hz-ui` | 17 | 41 | `components/ui/*` / Native Equivalent |
| `Skeleton` | Empty / Error / Loading State | `@/components/ui/skeleton` | 6 | 29 | `components/ui/*` / Native Equivalent |
| `HzProgressBar` | Progress Indicator | `@/components/humanizen/hz-ui` | 10 | 26 | `components/ui/*` / Native Equivalent |
| `StatusBadge` | Status Badge / Pill | `JSX/Built-in` | 16 | 20 | `components/ui/*` / Native Equivalent |
| `Progress` | Progress Indicator | `@/components/ui/progress` | 16 | 18 | `components/ui/*` / Native Equivalent |
| `CalendarClock` | Calendar Widget | `JSX/Built-in` | 13 | 17 | `components/ui/*` / Native Equivalent |
| `MasterHrmsWidget` | Widget Deck / Composite | `../primitives` | 2 | 14 | `components/ui/*` / Native Equivalent |
| `MasterHrmsWidgetHeader` | Widget Deck / Composite | `../primitives` | 2 | 14 | `components/ui/*` / Native Equivalent |
| `MessageSquareWarning` | Payroll / Finance Summary | `JSX/Built-in` | 7 | 9 | `components/ui/*` / Native Equivalent |
| `Chart` | Chart / Visualization | `JSX/Built-in` | 5 | 8 | `components/ui/*` / Native Equivalent |
| `CoreModuleLockedView` | Empty / Error / Loading State | `@/components/core-module-guard` | 2 | 6 | `components/ui/*` / Native Equivalent |
| `FilterToolbar` | Search / Filter Control | `@/components/ui/filter-toolbar` | 5 | 5 | `components/ui/*` / Native Equivalent |
| `HzShiftRosterPlanner` | Attendance / Punch / Time | `@/components/humanizen/hz-shift-planner` | 2 | 4 | `components/ui/*` / Native Equivalent |
| `PieChart` | Chart / Visualization | `JSX/Built-in` | 2 | 4 | `components/ui/*` / Native Equivalent |
| `UnifiedCalendarApp` | Calendar Widget | `@/components/calendar/unified-calendar-app` | 3 | 3 | `components/ui/*` / Native Equivalent |
| `CalendarOff` | Calendar Widget | `JSX/Built-in` | 1 | 3 | `components/ui/*` / Native Equivalent |
| `HzStepTimeline` | Timeline / Activity Feed | `@/components/humanizen/hz-ui` | 3 | 3 | `components/ui/*` / Native Equivalent |
| `AccessDenied` | Empty / Error / Loading State | `@/components/access-denied` | 3 | 3 | `components/ui/*` / Native Equivalent |
| `HzDateRangeFilter` | Search / Filter Control | `@/components/humanizen/hz-ui` | 2 | 2 | `components/ui/*` / Native Equivalent |
| `Table` | Data Table | `JSX/Built-in` | 2 | 2 | `components/ui/*` / Native Equivalent |
| `AttendanceBadge` | Attendance / Punch / Time | `JSX/Built-in` | 1 | 2 | `components/ui/*` / Native Equivalent |
| `OrganizationAnnouncementsWidget` | Widget Deck / Composite | `@/components/dashboard/organization-announcements-widget` | 2 | 2 | `components/ui/*` / Native Equivalent |
| `WhosOutWidget` | Widget Deck / Composite | `./hr/whos-out` | 2 | 2 | `components/ui/*` / Native Equivalent |
| `OnboardingWidget` | Widget Deck / Composite | `./hr/onboarding` | 2 | 2 | `components/ui/*` / Native Equivalent |
| `TasksKanbanView` | Task / Kanban / Gantt | `../views/tasks-kanban-view` | 2 | 2 | `components/ui/*` / Native Equivalent |
