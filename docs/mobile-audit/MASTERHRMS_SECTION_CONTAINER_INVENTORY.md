# MASTERHRMS — Page Sections & Containers Forensic Inventory

**Audit Date:** 2026-12-14  

## Summary Counts
| Metric | HR Portal | Employee Portal | Deduplicated Total |
|---|---:|---:|---:|
| Unique layout/container components | 19 | 17 | 19 |
| Container instances across pages | 2689 | 1319 | 3968 |
| Unique page section types | 21 | 20 | 21 |
| Page section instances | 2196 | 1109 | 3271 |
| Forms (unique / instances) | 1 / 148 | 1 / 45 | 1 / 190 |
| Modals / Dialogs (unique / instances) | 2 / 482 | 1 / 314 | 2 / 788 |
| Drawers / Sheets (unique / instances) | 1 / 10 | 1 / 5 | 1 / 15 |

## Container Hierarchy & Constraints
- **Page Shell (`HzPageShell` / `.page-wrapper`):** Full-width fluid workspace shell with min-width `0` inside sidebar flex layout; mobile adapts to `SafeAreaView` + `LiquidScrollView`.
- **Header & Breadcrumbs (`PageHeader` / `HzPageHeader`):** Sticky/top title + subtitle + primary action button + breadcrumb chain -> mobile adapts to `HeaderToolbar` / `Stack.Screen` header + compact action pill.
- **KPI Strip (`HzKpiStrip` / `.grid-cols-4`):** 2–5 column desktop CSS grid -> mobile adapts to 2-column compact `AppCard` grid with `RollingNumber` & skeleton placeholders.
- **Content Cards & Tables (`Card` / `HzSectionCard` / `Table`):** Horizontal scrollable tables on desktop -> mobile adapts to stacked metadata list cards with status badges and trailing action chevrons.
- **Modals & Drawers (`Dialog` / `Sheet`):** 481 HR + 314 ME dialog invocations -> mobile adapts short forms/confirms to `expo-router` modal sheets (`app/sheets/*`) and filters to bottom sheets.

## Detailed Containers Inventory
| Container Component | Category | Unique Pages | Instances |
|---|---|---:|---:|
| `Dialog` | Modal Container | 197 | 787 |
| `DialogContent` | Modal Container | 197 | 787 |
| `Card` | Section / Card Container | 163 | 721 |
| `CardContent` | Section / Card Container | 159 | 614 |
| `div.grid` | Grid Layout | 286 | 286 |
| `form` | Form Container | 137 | 190 |
| `table` | Table Wrapper Container | 129 | 173 |
| `Table` | Table Wrapper Container | 89 | 106 |
| `TabsContent` | Tab Container | 24 | 100 |
| `HzSectionCard` | Section / Card Container | 18 | 78 |
| `Tabs` | Tab Container | 26 | 28 |
| `HzKpiStrip` | KPI Strip Container | 23 | 26 |
| `HzTabBar` | Tab Container | 21 | 21 |
| `HzPageShell` | Page Shell | 17 | 17 |
| `Sheet` | Drawer Container | 11 | 15 |
| `SheetContent` | Drawer Container | 11 | 15 |
| `Table` | Table Wrapper Container | 2 | 2 |
| `AlertDialog` | Modal Container | 1 | 1 |
| `AlertDialogContent` | Modal Container | 1 | 1 |
