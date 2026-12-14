# Workspace Agent Instructions

When interacting with Cloudflare, use the cf CLI unless the project has a Wrangler configuration file.

---

# Master HRMS — Root UI & Design System Enforcement Standard

## 1. Authoritative Root Theme Principle
The UI architecture, design tokens, component library, and layout structures established in `HRMS-HTML/` and showcased across the 32 Root UI pages (`/ui-*`, `/form-*`, `/tables-*`, `/chart-*`) represent the **MANDATORY ROOT STANDARD** for the entire Master HRMS platform.

**ALL upcoming and existing pages, sections, widgets, modals, forms, and elements created or refactored MUST strictly conform to this Root Theme and Structure.**

---

## 2. Core Architectural & Component Standards

### A. Typography & Page Layout Containers
- **Root Page Wrapper (full-width, no side gutters)**: the shell (`.page-wrapper .content`) already supplies the only page padding. Page roots MUST NOT add `container`, `mx-auto`, `max-w-*`, or `p-*`/`px-*`/`py-*` of their own. Use `page-enter` for the standard smooth entrance animation (respects `prefers-reduced-motion`). Every workspace page under `CMS/src/app/(workspace)/...` MUST be structured inside:
  ```tsx
  <div className="w-full min-w-0 space-y-6 page-enter">
    <PageHeader
      title="Page Title"
      description="Brief descriptive subtitle explaining module capabilities."
      actions={<Button variant="primary">Primary Action</Button>}
    />
    {/* Page Content: KPI Cards, Data Tables, Charts, Form Panels */}
  </div>
  ```
- **Heading Scale**: H1 (`text-xl font-bold tracking-tight text-foreground`), H2 (`text-lg font-bold`), H3 (`text-base font-semibold`).

### B. Icons & Symbols (Zero Raw Emojis)
- Use ONLY the 4 official vector icon font families loaded in `(workspace)/layout.tsx`:
  - **Phosphor Icons**: `<i className="ph ph-*" />` or `<i className="ph-duotone ph-*" />`
  - **Tabler Icons**: `<i className="ti ti-*" />`
  - **Lucide Icons**: `<i className="icon icon-*" />` or Lucide React components
  - **FontAwesome 6.5.1**: `<i className="fa-solid fa-*" />`
- **NEVER** use unstyled raw emojis or unicode approximations.

### C. Color Tokens & Semantic Accents
- **Primary**: `#0d6efd` (`bg-primary`, `text-primary`, `border-primary`)
- **Dark / Slate**: `#0f172a` (`bg-slate-900`, `text-slate-900`, `dark:bg-card`)
- **Success**: `#16a34a` (`bg-emerald-600`, `text-emerald-600`)
- **Warning**: `#f59e0b` (`bg-amber-500`, `text-amber-600`)
- **Danger / Error**: `#e11d48` (`bg-rose-600`, `text-rose-600`)
- **Info**: `#0284c7` (`bg-sky-600`, `text-sky-600`)
- **Soft / Ghost Accents (10% Alpha)**: Use `bg-*-500/10 text-*-600 border border-*-500/20` for badges, subtle notifications, and icon badges.

### D. Component Library Primitives
1. **Alerts**:
   - Import from `@/components/ui/alert`.
   - Use variants: `primary`, `dark`, `warning`, `info`, `success`, `danger`, `ghost-*`, `border-*`, `outline-*`.
   - Include contextual Phosphor icons and dismiss handlers where appropriate.
2. **Buttons**:
   - Import from `@/components/ui/button`.
   - Use variants: `primary`, `secondary`, `destructive`, `outline`, `ghost`, `soft` (`bg-primary/10`), `success`, `warning`.
   - Sizing: `xs`, `sm`, `default` (md), `lg`.
3. **Badges**:
   - Import from `@/components/ui/badge`.
   - Prefer soft ghost variants: `soft`, `success`, `warning`, `info`, `purple`.
4. **Cards & KPI Metric Cards**:
   - Use `<Card>` from `@/components/ui/card` or `<StatCard>` from `@/components/ui/stat-card`.
   - Always include borders `border border-border/80 rounded-xl bg-card shadow-xs`.
5. **Modals & Dialogs**:
   - Modern Web Guidance compliant native `<dialog>` or Radix `<Dialog>` with `showModal()`.
   - Auto-manage backdrop light dismiss and safe autofocus on cancellation controls.
6. **Data Tables & Lists**:
   - Container: `<div className="overflow-x-auto border border-border/80 rounded-lg">`.
   - Headers: `<th className="bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground p-3">`.
   - Rows: Alternating hover states `hover:bg-muted/40 transition-colors`.
7. **Charts & Telemetry**:
   - ALWAYS use declarative `react-apexcharts` dynamically imported with `{ ssr: false }` inside `<Suspense>`.
   - NEVER inject vanilla DOM-manipulating chart scripts into React Virtual DOM containers.
8. **Documentation & Showcases**:
   - Use `<PreviewCard title="..." code="...">` from `@/components/ui/preview-card` with interactive "Show Code" / "Show Preview" toggle and single-click copy feedback.

---

## 3. Strict Compliance Protocol (Web / CMS)
Whenever creating a new page or editing an existing component under `CMS/`:
1. Verify layout uses standard `w-full min-w-0 space-y-6 page-enter` and `PageHeader`.
2. Verify all buttons, badges, tables, and alerts import from `@/components/ui/...`.
3. Verify all icons use standard Phosphor/Tabler/Lucide classes.
4. Verify all endpoints use live realtime safe unwraps `res?.data || res || {}`.
5. Verify zero console errors and hydration warnings in browser testing.

---

# Master HRMS Mobile App (`mobile-app/`) — Native iOS 26+ (Liquid Glass) & Root Design Enforcement Standard

All existing and upcoming mobile screens, tabs, sheets, components, and flows under `mobile-app/` MUST preserve the **Master HRMS Root Brand Identity** (Brand Orange `#FF6B00`, Primary Blue `#0D6EFD`, Violet `#7C3AED`, Public Sans typography, cohesive Master HRMS UI/UX flows) while strictly complying with the **7 Native iOS 26+ (Liquid Glass) Rules** below so no screen looks AI-generated or web-ported:

1. **Tab Bar (`NativeTabs` only)**:
   - Use Expo Router `NativeTabs` (`expo-router/native-tabs`) with `minimizeBehavior="onScrollDown"`, `tintColor={theme.brandPrimary}`, SF Symbols that switch to `.fill` when selected (`sf={{ default, selected }}`), Material Symbols (`md`) for Android, at most 5 tabs, and `role="search"` for the global search/workspace launcher tab.
   - **NEVER** use JS `<Tabs>`, custom `tabBarStyle` backgrounds/heights, floating center FABs, or `createBottomTabNavigator`.
2. **Icons (`expo-symbols` `SymbolView` only — Zero Decorative Sparkles or Emojis)**:
   - Use `SymbolView` from `expo-symbols` (via shared `<AppSymbol>`) with optical `weight` matched to adjacent text and filled variants when selected.
   - **NEVER** import `lucide-react-native`, `@expo/vector-icons`, or `react-native-vector-icons` in new/refactored screens, and **NEVER** use emojis or decorative `Sparkles` (`✨`) icons on buttons or headers.
3. **Lists & Grouped Surfaces (Inset Grouped Sections — Zero Per-Row Card Soup)**:
   - Group related list items inside a single inset grouped section (`<GroupedSection>` / `<GroupedRow>`) with `borderCurve: 'continuous'` and inset `StyleSheet.hairlineWidth` separators.
   - **NEVER** wrap every list row in its own `borderWidth: 1` + `#E5E7EB` + `shadowOpacity`/`elevation` box.
4. **Headers & Navigation Chrome (Native Stack Headers & `Stack.Toolbar`)**:
   - Keep native stack headers enabled (`headerLargeTitleEnabled: true` + `headerTransparent: true` on top-level tab stacks; system back button with swipe-back and long-press history on pushed screens; `Stack.Toolbar` for trailing/leading header actions; `Stack.SearchBar` for native search).
   - **NEVER** set `headerShown: false` to draw fake JS titles or boxed back buttons inside screen content (except full-bleed splash/onboarding/auth entry screens).
5. **Modals & Sheets (`presentation: 'formSheet'` only)**:
   - Present create/edit/config/badge overlays as Expo Router stack routes with `presentation: 'formSheet'`, `sheetAllowedDetents`, and `sheetGrabberVisible: true`; put Cancel/Close (top-left) and Save/Done (top-right) in `<Stack.Toolbar>`, let iOS 26 half-height sheets inherit the inset Liquid Glass background (no opaque custom backdrop), and promote drill-down detail views to pushed stack screens.
   - **NEVER** render `<Modal transparent>` dark-scrim centered popups closed only by an `X` button.
6. **Feedback & Tactile Confirmation (In-Place State + `expo-haptics`)**:
   - Reflect mutation outcomes directly in place (with layout animation) + `Haptics.notificationAsync(Success/Error)`, offer Undo for destructive actions where sensible, and show recoverable errors inline next to the affected control.
   - **NEVER** use `Alert.alert("Success"...)`, dismissible toast banners for normal mutations, or `"Coming soon"` placeholders.
7. **Dark Mode & Semantic System Colors (`Color.ios` + `DynamicColorIOS`)**:
   - Keep `"userInterfaceStyle": "automatic"` and dark splash-screen config in `app.json`.
   - Back neutral surfaces, labels, fills, and separators with `Color.ios` / `PlatformColor` and brand accents with `DynamicColorIOS` via `@/theme/tokens` (`useAppTheme()`).
   - **NEVER** hardcode `'#fff'`, `'#FFFFFF'`, `'#000'`, `'#000000'`, `'white'`, `'black'`, or light-only Tailwind Slate hexes (`#F8FAFC`, `#F1F5F9`, `#0F172A`, `#64748B`) directly in screens or components.
8. **Interaction, Keyboard & Responsive Hygiene (4 Bonus Rules)**:
   - **Rows use `Pressable` with system background highlight** (`Color.ios.systemFill` / `theme.bgSurfaceAlt`), NEVER `TouchableOpacity` or opacity-fade on list rows (reserve scale/opacity for buttons).
   - **Keyboard ergonomics**: Every `<TextInput>` sets appropriate `autoComplete` (`email`, `current-password`, `new-password`, `one-time-code`, `tel`, `name`), `textContentType`, `keyboardType`, `autoCapitalize`, and `returnKeyType`.
   - **No fake glass in content**: Let system bars/sheets carry Liquid Glass; never add blurred glassmorphism cards inside scrolling content.
   - **No fixed widths**: Use `useWindowDimensions()` and `flex`, NEVER `Dimensions.get()`.
   - **Continuous corners**: Add `borderCurve: 'continuous'` alongside every non-pill `borderRadius`.

## Mobile Compliance Checklist for Every Upcoming Page
Before shipping any new or updated mobile screen in `mobile-app/`:
- [ ] Uses native `NativeTabs` / native `<Stack>` header (`headerLargeTitleEnabled` on root tabs, `Stack.Toolbar` for actions, `contentInsetAdjustmentBehavior="automatic"` on scroll views).
- [ ] Uses `SymbolView` (`expo-symbols`) with matched weight and filled selected state (zero Lucide/emoji/sparkles).
- [ ] Uses inset grouped sections with `borderCurve: 'continuous'`, hairline separators inset to row text, and `Pressable` background highlight (zero per-row bordered shadow cards or `TouchableOpacity`).
- [ ] Uses Expo Router `presentation: 'formSheet'` with `sheetAllowedDetents`, `sheetGrabberVisible`, native `Stack.Toolbar` Close/Save actions, and system sheet background.
- [ ] Uses in-place state updates (animated) + `expo-haptics` + inline errors + Undo for destructive actions (zero `Alert.alert` / toasts / placeholders).
- [ ] Uses `useAppTheme()` backed by `Color.ios` + `DynamicColorIOS` (verified in Light & Dark Mode with zero Tailwind Slate / `#fff` / `#000` hexes).
- [ ] Every `<TextInput>` sets `autoComplete`, `textContentType`, `keyboardType`, `autoCapitalize`, `returnKeyType`; zero `Dimensions.get` or fake content glass.
- [ ] Uses `<EmptyState />` (`@/components/ui/state-view`) with `appearance="filled"`, `accent="primary"`, `backdrop="floor"` for every empty list, tab, or modal state.
- [ ] Passes `cd mobile-app && npm run typecheck` with zero errors.

---

# Master HRMS — Animated Empty States Standard (Web CMS & Mobile App)

ALL empty lists, zero-data tables, search zero-results, empty inbox/chat/notification panels, and empty dashboards across **BOTH Webapp (`CMS/`) and Mobile App (`mobile-app/`)** — including every **upcoming page** — MUST use the shared Master HRMS animated SVG Empty State system with the following mandatory visual configuration:

- **`appearance`: `"filled"`** (layered primary-tinted surfaces)
- **`accent`: `"primary"`** (bound dynamically to the active Theme Primary Color — `var(--primary)` on Web CMS; `tenant.primaryColor` / `brandPrimary` on Mobile App)
- **`backdrop`: `"floor"`** (2:1 isometric diamond tile grid with softly pulsing cells and radial plinth fade)

## Usage Rules

### Webapp (`CMS/`)
- **Primary component**: Import `<EmptyState />` from `@/components/system-states` (or `<NoSearchResults />` for zero search matches, and `<DataTable />` which renders `<EmptyState compact />` automatically).
- **Direct illustration library**: All 179 animated SVG illustrations live in `CMS/src/components/empty-states/` (`Empty`, `EmptyImage*`, `resolveEmptyIllustration`, `EmptyIllustrationName`) and are styled globally via `CMS/src/components/empty-states/empty.css` (imported in `CMS/src/app/globals.css`).
- **Auto-matching & explicit override**: `<EmptyState title="..." description="..." />` automatically resolves the closest matching illustration from `title`, `description`, and current `pathname`, or accepts an explicit `illustration="invoices" | "employees" | "chat" | ...` prop.
- **Compact mode for tables/cards**: Pass `compact` inside `<td>` or tight widgets (`<EmptyState compact title="..." />`).
- **NEVER** render plain text `"No records found"` table cells or static Lucide icon circles for empty states.

### Mobile App (`mobile-app/`)
- **Primary component**: Import `<EmptyState />` from `@/components/ui/state-view`.
- **Engine**: Powered by `<AnimatedEmptyIllustration />` (`mobile-app/components/empty-states/animated-empty-illustration.tsx`) with 99 domain-matched native `react-native-svg` + `react-native-reanimated` illustrations (`illustrations-data.ts` + `resolve-illustration.ts`), respecting `useReducedMotion()`, Light & Dark Mode, and live tenant/theme primary color.
- **Auto-matching & explicit override**: `<EmptyState title="..." message="..." />` automatically matches the best illustration or accepts `illustration="..."` and `compact`.
- **NEVER** render raw text-only empty placeholders or static icons for empty lists, sheets, or panels.

## Canonical Domain-to-Illustration Mapping
| Module / Screen | Illustration Key |
| --- | --- |
| Employees / Directory / HR / Colleagues | `teams` / `attendees` / `departments` |
| Groups / Teams / Departments | `groups` / `teams` / `departments` |
| Attendance / Timesheets / Shifts / Overtime | `shifts` / `hours-logged` / `appointments` |
| Leave / Holidays / Events / Schedule | `leave-requests` / `appointments` |
| Payroll / Payslips / Salary / Invoices / Billing | `receipts` / `bank-accounts` / `budgets` |
| Expenses / Wallet / Reimbursement / EWA | `expenses` / `wallet` |
| Chat / Direct Messages / Replies | `chat` / `conversations` / `threads` |
| Calls / Audio & Video History | `calls` / `voicemails` |
| Notifications / Alerts / Broadcasts | `alerts` / `bell` / `tray` |
| Projects / Tasks / Kanban / Checklists | `assignments` / `pipelines` / `notes` |
| Support Tickets / Helpdesk | `cases` / `help-articles` |
| Leads / Deals / Sales / CRM Pipeline | `leads` / `deals` / `customers` / `pipelines` |
| Reports / Analytics / Charts / KPIs | `charts` / `dashboards` / `insights` / `metrics` |
| Documents / Policies / Files / Folders | `folder` / `folders` / `attachments` / `contracts` |
| Assets / Equipment / Inventory / Products | `assets` / `inventory` / `devices` / `packages` |
| Performance / Appraisals / Goals / Milestones | `achievements` / `leaderboard` / `promotions` |
| Training / Courses / Certifications | `certificates` / `courses` / `lessons` |
| Recruitment / Jobs / Candidates / Interviews | `job-openings` / `candidates` / `applications` |
| Search Zero Results / Filters | `dots` / `queries` |
| Starred / Bookmarks / Reactions / Favorites | `pinned` / `likes` |
| Audit Logs / Activity / Versions | `audit-logs` / `versions` / `sessions` |
| Settings / Permissions / Security / Integrations | `permissions` / `secrets` / `webhooks` / `connections` |

---

# Master HRMS — Canonical File, Export & Folder Icons Standard (Web CMS & Mobile App)

ALL export buttons, download buttons, file manager tiles, document vaults, attachment previews, and folder indicators across **BOTH Webapp (`CMS/`) and Mobile App (`mobile-app/`)** — including every **upcoming page** — MUST strictly use these 4 official brand icon assets (NEVER monochrome Lucide/Phosphor/SF-Symbol substitutes for these 4 file types):

| File / Action Type | Canonical Source Asset | Web Component (`@/components/ui/document-export-icons`) | Mobile Component (`@/components/ui/file-type-icon`) |
| --- | --- | --- | --- |
| **Excel / CSV / Spreadsheet** | `public/excel.svg` (`/excel.svg`) | `<ExcelIcon />` / `<CsvIcon />` | `<ExcelFileIcon />` (`assets/file-icons/excel.png`) |
| **PDF Export / Download / Stub** | `public/pdf.svg` (`/pdf.svg`) | `<PdfIcon />` | `<PdfFileIcon />` (`assets/file-icons/pdf.png`) |
| **Folder / Directory / Browse Files** | `public/FILE-MANAGER/Folder Open.ico` (`/FILE-MANAGER/Folder Open.ico`) | `<FolderIcon />` | `<FolderFileIcon />` (`assets/file-icons/folder-open.png`) |
| **Word / Docs / `.doc` / `.docx`** | `public/FILE-MANAGER/docx_icon.svg` (`/FILE-MANAGER/docx_icon.svg`) | `<DocIcon />` / `<DocxIcon />` | `<DocFileIcon />` (pixel-exact `react-native-svg`) |

- For dynamic filenames or MIME types, use `<CanonicalFileIcon kind={...} />` with `resolveCanonicalFileKind(nameOrMime, isFolder)`.
- **NEVER** use `<FileSpreadsheet />`, `<Folder />`, `<FolderOpen />`, `ph-file-pdf`, `ph-file-xls`, `ph-file-csv`, `ph-file-doc`, or generic `<Download />` / `arrow.down.doc` icons on PDF, Excel/CSV, Folder, or Word/DOCX export, download, or file-manager actions.



