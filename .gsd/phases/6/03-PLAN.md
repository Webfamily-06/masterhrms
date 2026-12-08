---
phase: 6
plan: 3
wave: 2
depends_on: ["01", "02"]
files_modified:
  - mobile-app/app/apps/projects.tsx
  - mobile-app/app/apps/sales.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "mobile-app/app/apps/projects.tsx delivers the full WorkDo Project Management Mobile App experience with FlashList virtualization, project switcher pills, status filters, priority/due badges, inline status advancement, and Create Task modal"
    - "mobile-app/app/apps/sales.tsx delivers the full WorkDo Field Sales Mobile App experience with FlashList virtualization, hoisted Intl currency formatter, revenue KPI cards, payment status filter chips, and Quick Field Order modal"
    - "Both screens follow vercel-react-native-skills (FlashList, React.memo list rows, StyleSheet.create, Pressable over TouchableOpacity, explicit Text/AppText wrapping, no falsy && rendering bugs, ZERO raw emojis)"
  artifacts:
    - "mobile-app/app/apps/projects.tsx exists and passes tsc --noEmit"
    - "mobile-app/app/apps/sales.tsx exists and passes tsc --noEmit"
  key_links:
    - "projects.tsx uses hrmsApi.getMobileProjects, getMobileProjectDetail, createMobileProjectTask, and updateMobileProjectTask"
    - "sales.tsx uses hrmsApi.getMobileSales and createMobileSale"
---

# Plan 6.3: Mobile Super-App Suites — Projects Management (`apps/projects.tsx`) & Field Sales (`apps/sales.tsx`)

<objective>
Implement WorkDo's **Project Management Mobile App** (`mobile-app/app/apps/projects.tsx`) and **Field Sales Mobile App** (`mobile-app/app/apps/sales.tsx`) directly inside Master HRMS's Expo Super-App using `@shopify/flash-list`, `lucide-react-native`, and TanStack Query.

Purpose: Give field managers and delivery teams native mobile task execution, project progress tracking, sales order visibility, and mobile order creation with smooth 60fps FlashList performance.
Output: `mobile-app/app/apps/projects.tsx` and `mobile-app/app/apps/sales.tsx` compiling with 0 errors under `npm --prefix mobile-app run typecheck`.
</objective>

<context>
Load for context:
- mobile-app/AGENTS.md
- .agents/skills/vercel-react-native-skills/SKILL.md
- mobile-app/services/hrms-api.ts
- mobile-app/hooks/use-app-theme.ts
- mobile-app/components/ui/screen-header.tsx
- mobile-app/components/ui/app-card.tsx
- mobile-app/components/ui/app-button.tsx
- mobile-app/components/ui/badge.tsx
- mobile-app/app/apps/tasks.tsx
</context>

<tasks>

<task type="auto">
  <name>Build mobile-app/app/apps/projects.tsx (WorkDo Project Management Mobile Suite)</name>
  <files>mobile-app/app/apps/projects.tsx</files>
  <action>
    Read `mobile-app/app/apps/tasks.tsx` and `mobile-app/components/ui/*` first to match exact design tokens, headers, safe areas, and component props!
    Create `mobile-app/app/apps/projects.tsx`:
    1. Use `SafeAreaView`, `<OfflineBanner />`, and `<ScreenHeader title="Projects Workspace" subtitle="Tasks, milestones & sprint progress" />`.
    2. Fetch projects directory via `useQuery(['mobile-projects'], hrmsApi.getMobileProjects)` and selected project detail via `useQuery(['mobile-project-detail', selectedProjectId], () => hrmsApi.getMobileProjectDetail(selectedProjectId!))`.
    3. Horizontal project selector pills (`Pressable`), summary KPI strip (Total Tasks, In Progress, Completed, Progress %), and status filter pills (`All`, `To Do`, `In Progress`, `Done`).
    4. Render tasks using `@shopify/flash-list` (`FlashList`) with a `React.memo`-wrapped `TaskRow` component using `StyleSheet.create`, Lucide icons ONLY (ZERO raw emojis), priority & status `<AppBadge>`, due date, assignee, and one-tap **Advance Status** `Pressable` (`todo` -> `in_progress` -> `done` calling `hrmsApi.updateMobileProjectTask` + cache invalidation).
    5. Add a native `<Modal presentationStyle="pageSheet" animationType="slide">` **New Task** modal (title, description, priority selector, due date) submitting to `hrmsApi.createMobileProjectTask`.
    6. Follow `vercel-react-native-skills`: never use falsy `&&` (use `condition ? <El /> : null`), stabilize callbacks with `useCallback`, hoist formatters outside render, avoid inline style objects inside FlashList items.
    AVOID: Using raw `TouchableOpacity`, `ScrollView` for long task lists, or raw emojis.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>projects.tsx renders cleanly with FlashList and passes tsc --noEmit.</done>
</task>

<task type="auto">
  <name>Build mobile-app/app/apps/sales.tsx (WorkDo Field Sales & Orders Mobile Suite)</name>
  <files>mobile-app/app/apps/sales.tsx</files>
  <action>
    Create `mobile-app/app/apps/sales.tsx`:
    1. Use `SafeAreaView`, `<OfflineBanner />`, and `<ScreenHeader title="Field Sales & Orders" subtitle="POS receipts, invoices & quick orders" />`.
    2. Hoist `Intl.NumberFormat` currency formatter outside components (`vercel-react-native-skills` `js-hoist-intl`).
    3. Fetch sales ledger via `useQuery(['mobile-sales', statusFilter], () => hrmsApi.getMobileSales({ paymentStatus: statusFilter === 'all' ? undefined : statusFilter }))`.
    4. Top KPI strip (`Total Orders`, `Paid Revenue`, `Pending Balance`) + horizontal payment status filter chips (`All`, `Paid`, `Partial`, `Unpaid`) + `<TextInput>` search bar.
    5. Render orders using `@shopify/flash-list` (`FlashList`) with a `React.memo`-wrapped `SaleRow` component displaying invoice/reference number, customer name, item count, formatted total, payment status `<AppBadge>`, and date — Lucide icons ONLY, ZERO raw emojis.
    6. Add a native `<Modal presentationStyle="pageSheet" animationType="slide">` **Quick Field Order** modal (customer name, item description, quantity, unit price, payment status, notes) submitting to `hrmsApi.createMobileSale` with optimistic/invalidated refresh and clear inline error feedback.
    AVOID: Using raw `TouchableOpacity`, inline style objects in FlashList items, falsy `&&` rendering, or raw emojis.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>sales.tsx renders cleanly with FlashList and passes tsc --noEmit.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix mobile-app run typecheck` exits 0
- [ ] Both `projects.tsx` and `sales.tsx` use `FlashList`, `React.memo`, `Pressable`, `StyleSheet.create`, and 0 raw emojis
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
