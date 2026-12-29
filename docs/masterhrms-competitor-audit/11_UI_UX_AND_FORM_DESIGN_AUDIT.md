# 11 — UI/UX & FORM DESIGN AUDIT (PHASE 7)

> **Accessibility & Design Standard:** Audited against MasterHRMS Permanent UI/UX Rules (44px minimum tap target, 16px minimum body/input text, proximity spacing, 4.5:1 contrast, grouped lists >7 items, single accent CTA, Squint Test) and accessible competitor UX patterns (exact competitor pixel dimensions are NOT invented).

---

## 1. Phase 7 – UI/UX & Form Design Audit

### 1.1 Core Reusable UI Primitives (`CMS/src/components/ui/**` & `globals.css`)

| Component / File | Height / Tap Target | Font Size | Radius | A11y / Notes | Rule Compliance |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `input.tsx:13-15` | `min-h-[44px] sm:min-h-[36px]` | `text-base md:text-sm` | `rounded-lg` (8px) | Shrinks to **36px** at `≥640px` (`sm:`) and **14px** at `≥768px` (`md:`, triggers iPad Safari zoom) | **FAIL** Rules #1 & #2 |
| `select.tsx:25,117` | Trigger `sm:min-h-[36px]`; Item `sm:min-h-[32px]` | `md:text-sm` | `rounded-lg` | Shrinks to **36px/32px** and **14px** on tablet/desktop | **FAIL** Rules #1 & #2 |
| `textarea.tsx:12` | Auto height | `text-base` (16px) | `rounded-lg` | Consistent 16px, but callers override with `text-xs` (`12px`) | **PARTIAL** |
| `button.tsx:9,25-29` | `default: 36px`, `sm: 32px`, `xs: 28px`, `lg: 40px`, `icon: 36px` (`≥640px`) | `text-sm` (14px) | `rounded-lg` | Uses sluggish `transition-all duration-700` (700ms lag on hover/state) | **FAIL** Rule #1 |
| `dialog.tsx:43-54` | Full-height right drawer (`h-dvh`); close button `min-h-11 min-w-11` (44px) | Inherited | `sm:rounded-l-2xl` | Forces **every** `<Dialog>` into a side drawer *after* `className`, breaking `max-h-[90vh]` callers | **PARTIAL** |
| `sheet.tsx:42-45` | Full height | Inherited | None | Mobile width `w-3/4` = `270px` on `360px` phone unless caller passes `w-full` | **PARTIAL** |
| `phone-input.tsx:107,112,169` | `h-9` (36px) | `text-sm` | `rounded-md` (6px) | Radius mismatch vs `Input` (8px); country selector button lacks `aria-label`/`aria-expanded` | **FAIL** Rules #1, #2 & A11y |
| `data-table.tsx:148,173,193-233` | Pagination `size-7` (**28×28px**) | Cells `text-xs` (12px) | `rounded-lg` | Zero column sorting support in primitive | **FAIL** Rules #1 & #2 |
| `standard-pagination.tsx:76,108,125` | Controls `h-8` (32px) | `text-xs`/`text-sm` | `rounded-md` | Below 44px minimum tap target | **FAIL** Rule #1 |
| `form-field.tsx:1-66` | N/A (wrapper) | N/A | N/A | Properly wires `<Label htmlFor>`, `aria-invalid`, `aria-describedby` — **0 usages across `CMS/src`** | **UNUSED** |
| `searchable-combobox.tsx:1-128` | Standard | Standard | `rounded-lg` | Client-side only (no async search/virtualization); used only in Tenant Onboarding | **LIMITED** |

### 1.2 Inspected Major Forms & Views (14 Required Views)

1. **`/auth`** (`CMS/src/app/auth/page.tsx` + `UnifiedAuthPage.tsx:1-1441`): Clean layout; infinite idle animation removed from right panel (`L1367`). Inherits `Input`/`Button` `sm:` shrinking.
2. **`/tenant/onboarding`** (`TenantOnboardingExperience.tsx:1-1207`): Only major flow adopting `SearchableCombobox`. Several `<Label>`/`<label>` elements lack `htmlFor` and `aria-invalid`.
3. **`/hr/employees`** (+ `/new`, `/import`, Quick Hire) (`hr/employees/page.tsx:1-2163`, `new/page.tsx:1-2152`, `quick-hire-drawer.tsx:1-438`, `import/page.tsx:1-458`):
   - Server-side pagination via `useMasterList` (`defaultLimit: 10`).
   - Action icon buttons overridden to `h-7 w-7` (**28×28px**, `hr/employees/page.tsx:1572-1635`); filter inputs `h-9 text-xs` (`L1699`); import inputs `h-7 text-xs` (`import/page.tsx:433`).
   - Reporting Manager `<Select>` in `new/page.tsx:369,1203` caps query at `limit: 100` (employees 101+ cannot be selected!).
   - Delete confirmation dialog (`hr/employees/page.tsx:1945`) misleadingly warns "This action cannot be undone" even though backend performs a statutory soft delete.
4. **`/hr/organization`** (`organization/page.tsx:1-194`, `branches/page.tsx:1-644`): Server-side pagination (`defaultLimit: 10`). Action icons `h-8 w-8` (`32px`, `branches/page.tsx:311-355`); search input `h-9 text-xs` (`L221`).
5. **`/hr/attendance`** (`attendance/page.tsx:1-200`, `records/page.tsx:1-1991`): Adjust modal uses native `<select>` capped at `limit=200` (`L152,1401`); inputs `h-9 text-xs` (`L1418`); hardcoded `bg-emerald-600` (`L702`) competes with `--primary`.
6. **`/hr/leave`** (`leave/page.tsx:1-91`, `applications/page.tsx:1-2110`): Inputs `h-9 text-xs` (`L1510`); textarea `text-xs` (`L1665`); competing accent `bg-emerald-600`/`bg-[#00a76f]` (`L1577`).
7. **`/hr/payroll`** (`payroll/page.tsx:1-135`, `_tabs/wizard-shell.tsx:1-220`, `_tabs/step3-approve-release.tsx:1-354`): Structured multi-step wizard shell with explicit step progress visibility.
8. **`/hr/recruitment`** (`recruitment/page.tsx:1-168`, `job-posting-wizard.tsx:1-800`): Multi-step wizard; multiple `<Label>` elements omit `htmlFor`/`aria-invalid`.
9. **`/hr/performance`** (`performance/page.tsx:1-173`, `goals/page.tsx:1-1052`): Client-side pagination/sorting over `limit=300` plain `<Select>` (`L144-292,837`); icon buttons `h-8 w-8` (`L669-706`); `max-h-[90vh]` overridden by drawer `<Dialog>` (`L828`); competing green CTA (`L969`).
10. **`/hr/lifecycle`** (`lifecycle/page.tsx:1-150`, `resignations/page.tsx:1-1146`): Client-side pagination over `limit=300` plain `<Select>` (`L177-305,771`); icon buttons `h-8 w-8` (`L711-748`); drawer `<Dialog>` collision (`L760`); competing green CTA (`L928`).
11. **`/hr/assets`** (`assets/page.tsx:1-113`, `_tabs/inventory-tab.tsx:1-1681`): Client-side pagination (`L230-322`); Assign Modal uses native `<select>` capped at `limit: 200` (`L222,1352`); competing green CTA (`L1318`).
12. **`/me/profile`** (`me/profile/page.tsx:1-132`, `_tabs/personal-tab.tsx:1-170`): Clean grouped card layout; inherits base primitive sizing.
13. **`/me/leave`** (`me/leave/page.tsx:1-78`, `_tabs/overview-tab.tsx:1-480`): Hard truncates leave history via `slice(0, 20)` (`L377`) with no pagination; textarea `text-xs` (`L457`).
14. **`/tenant/roles`** (`tenant/roles/page.tsx:1-90`, `_tabs/roles-simplified-tab.tsx:1-800`): Grouped RBAC matrix; inherits `sm:` primitive sizing.

### 1.3 Phase 7 Findings Ranked by Severity

- **[P1] Core UI Primitives Violate 44px Tap Target & 16px Input Rules on Tablet/Desktop:** `input.tsx:13-15`, `select.tsx:25,117`, `button.tsx:9,25-29`, `data-table.tsx:148,193-233`, `standard-pagination.tsx:76,108,125`, `phone-input.tsx:107,112` shrink interactive targets to `28–36px` and fonts to `12–14px`.
- **[P1] Zero Adoption of `<FormField>` Accessibility Primitive:** `CMS/src/components/ui/form-field.tsx` has **0 usages** in `CMS/src`; forms omit `htmlFor`, `aria-invalid`, and `aria-describedby`.
- **[P1] Missing Searchable Combobox on Employee Dropdowns (Breaks 500+ Employee Tenants):** Reporting Manager (`limit: 100`), Attendance Adjust (`limit: 200`), Asset Assign (`limit: 200`), Goals (`limit: 300`), and Resignations (`limit: 300`) use plain `<Select>` or native `<select>`, silently hiding employees beyond the cap.
- **[P2] `<Dialog>` Force-Drawer Override:** `dialog.tsx:43-50` overrides caller `className` (`max-h-[90vh]`), turning all modals into full-height right-side drawers.
- **[P2] Client-Side Pagination / Hard Truncation on Operational Tables:** `goals/page.tsx`, `resignations/page.tsx`, `inventory-tab.tsx` paginate client-side; `me/leave/_tabs/overview-tab.tsx:377` silently slices to 20 rows.
- **[P2] Infinite Idle CSS Animations & Competing Accent Colors:** `CMS/src/styles/master-hrms.css` defines `liquid-float`, `orbit`, `neon-flicker`, `conic-spin`; multiple HR modals hardcode `bg-emerald-600`/`bg-[#00a76f]` instead of `--primary` (`#7367F0`).
- **[P3] Date Picker Fragmentation & Dead Dependency:** `309` raw `<input type="date">` elements ignore tenant date format preferences; `react-day-picker@^9.14.0` has **0 imports** in `CMS/src`; `flatpickr` is only used on 4 ERP dashboards (`CMS/src/lib/init-dashboard.ts:14`).
- **[P3] 700ms Button Transition Lag:** `button.tsx:9` uses `transition-all duration-700`, creating noticeably sluggish hover/focus feedback.

---
