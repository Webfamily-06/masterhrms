# MASTERHRMS — coss ui (Base UI) Adoption Feasibility Audit & Phased Migration Plan

**Date:** 2026-12-30  
**Status:** **Phase C-0 & Phase C-1 COMPLETED & VERIFIED (Local)** — Phase C-2 & C-3 remain deferred/optional future consolidation.  
**Audit Scope:** `CMS/` (`711` pages, `1,667` TS/TSX files, `51` existing Radix/UI primitives in `CMS/src/components/ui/` preserved untouched + `11` Base UI primitives isolated in `CMS/src/components/coss/`).

---

## 1. Executive Verdict

**HIGHLY FEASIBLE — Progressive Coexistence Only (Do NOT Big-Bang Overwrite).**

| Dimension | MasterHRMS CMS Current State (`VERIFIED`) | coss ui / Base UI Requirement | Compatibility |
|---|---|---|---|
| **Framework & React** | Next.js `16.5.3` (Turbopack), React `19.2.0` (`CMS/package.json`) | React 19 + Next.js App Router | **100% Compatible** |
| **CSS Engine** | Tailwind CSS `^4` + `@tailwindcss/postcss` `^4` + `tw-animate-css` (`CMS/src/app/globals.css`) | Tailwind CSS v4 native | **100% Compatible** |
| **shadcn Registry Config** | `CMS/components.json` configured with `@bklit`, `@mapcn`, `@trophy`, and `@coss` | `components.json` `@coss` namespace | **Completed (C-0)** |
| **Coexistence with Radix** | `27` `@radix-ui/react-*` packages untouched in `components/ui/`; `@base-ui/react` installed side-by-side in `components/coss/` | Single `@base-ui/react` package; coexists cleanly alongside Radix | **Completed (C-0)** |
| **Root Stacking Context** | `<body>` in `CMS/src/app/layout.tsx:187` updated with `isolate` | Base UI portals require `isolation: isolate` on app root | **Completed (C-0)** |

---

## 2. Empirical Coupling Audit Across `CMS/src` (`1,667` Files / `711` Pages)

Running `shadcn add --all --overwrite` would immediately break compilation and UX contracts across hundreds of pages:

| Pattern / Custom MasterHRMS Contract | Occurrences | Files Affected | Migration Constraint |
|---|---:|---:|---|
| `asChild` prop (Radix Slot) | **546** | **217** | Base UI replaces `asChild` with `render={<Component />}` |
| `onValueChange=` (Select / Tabs / Radio) | **1,147** | **311** | Base UI passes `(value \| null, eventDetails)` and `Select` needs `items` label mapping |
| `onOpenChange=` (Dialog / Popover / Menu) | **990** | **387** | coss ui renames `*Content` → `*Popup` / `*Panel` unless aliased |
| `onCheckedChange=` (Checkbox / Switch) | **295** | **125** | Base UI enforces strict `boolean` `checked` with separate `indeterminate` prop |
| `DialogContent` custom `variant="modal" \| "drawer"` (`dialog.tsx:39`) | **120** | **105** | Must preserve slide-over drawers, FIX-070 centered modals, `<OverlayScope>`, and `z-[9999]`/`z-[10000]` |
| `Button` custom variants (`primary`, `soft`, `success`, `warning`) (`button.tsx:12-24`) | **258** | **113** | Must preserve all custom variants, `loading` prop, and `min-h-11` sizes |
| Direct `@radix-ui/*` imports outside `components/ui/` | **6 files** | **6** | 5 animation wrappers + `approval-status-card.tsx` |

---

## 3. Mandatory MasterHRMS UX & Accessibility Overrides

Every adopted coss ui primitive/particle must be tuned to `.agents/rules/ux-and-accessibility-laws.md` (stock coss ui defaults to `h-8`/`h-9` and `text-sm` `14px`):

1. **44px Minimum Tap Targets (Rule 1):** Enforce `min-h-11` (`44px`) on all buttons, inputs, select triggers, tabs, switch hit areas, dialog close buttons, and menu rows.
2. **16px Minimum Body & Input Text (Rule 2):** Enforce `text-base` (`16px`) on inputs, selects, and body copy.
3. **Preserve Brand Tokens & Public Sans Light-Mode Default:** Do **not** run `shadcn init @coss/style` blindly; keep `CMS/src/styles/master-hrms.css` tokens, Public Sans typography, Light Mode default, 60-30-10 color ratio, and `4.5:1` contrast intact.
4. **Portal Z-Index Parity:** Align Base UI portal z-index layers (`z-[10000]` / `z-[10050]`) with existing Radix dialogs/selects during coexistence.

---

## 4. Phased Migration Roadmap & Execution Status

- **Namespace Isolation (`DONE`):** Installed 11 Base UI primitives under `CMS/src/components/coss/` (`button`, `combobox`, `dialog`, `field`, `fieldset`, `input`, `label`, `menu`, `number-field`, `scroll-area`, `spinner`, plus `index.ts` barrel) without touching `CMS/src/components/ui/`.
- **Phase C-0 (Foundation — `COMPLETED`):** Installed `@base-ui/react`, added `@coss` to `CMS/components.json`, added `isolate` to `CMS/src/app/layout.tsx` `<body>`, and applied all 4 MasterHRMS UX/accessibility overrides (`min-h-11`, `text-base`, `gap-1` proximity, `z-[10000]`/`z-[10050]` portal parity, high-contrast `text-destructive`).
- **Phase C-1 (High-ROI Pilot — `COMPLETED`):** Piloted Base UI `NumberField` (`locale="en-IN"` INR currency formatting, 44px ± controls, keyboard stepping) + `Field` / `Fieldset` on both Indian statutory payroll calculators (`CMS/src/app/tools/ctc-payroll-calculator/page.tsx` and `CMS/src/app/tools/pf-esi-gratuity-calculator/page.tsx`), verified with `CMS/src/tests/coss-ui-foundation.test.ts`, `cms:typecheck`, and `cms:build`.
- **Phase C-2 (Low-Coupling Consolidation — `QUEUED / OPTIONAL`):** Swap `tooltip`, `progress`, `separator`, `collapsible`, `accordion`, `scroll-area`, `slider`, `avatar` behind existing `components/ui/*` exports (removing 8–10 `@radix-ui/react-*` packages with 0 page edits).
- **Phase C-3 (High-Coupling Primitives — `QUEUED / LONG-TERM`):** Adapter-backed migration of `switch`, `checkbox`, `radio-group`, `tabs`, `popover`, `dropdown-menu`, `select`, `dialog`, `alert-dialog`, `sheet` + codemod of `asChild` → `render`, reducing 27 `@radix-ui/*` packages down to 1 `@base-ui/react`.
