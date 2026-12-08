---
phase: 6
plan: 4
wave: 2
depends_on: ["01", "02"]
files_modified:
  - mobile-app/app/apps/leads.tsx
  - mobile-app/app/apps/tickets.tsx
  - mobile-app/app/(tabs)/apps.tsx
  - mobile-app/app/_layout.tsx
autonomous: true
user_setup: []

must_haves:
  truths:
    - "mobile-app/app/apps/leads.tsx delivers the WorkDo CRM Lead Management Mobile App with FlashList pipeline, stage filter pills, one-tap Call/Email/WhatsApp Linking actions, stage advancement, and Add Lead modal"
    - "mobile-app/app/apps/tickets.tsx delivers the WorkDo Support Ticket Mobile App with FlashList queue, priority/SLA badges, Create Ticket modal, and Reply composer modal"
    - "mobile-app/app/(tabs)/apps.tsx dynamically renders the 5 WorkDo Super-App Suites (Attendance, Projects, Field Sales, CRM Leads, Support Tickets) filtered by tenant RBAC bootstrap (enabledModuleKeys) while preserving all existing 5 Quick Productivity apps and ESS categories"
    - "mobile-app/app/_layout.tsx hydrates GET /api/v1/mobile/bootstrap on authenticated launch and registers apps/projects, apps/sales, apps/leads, and apps/tickets in the Stack navigator"
  artifacts:
    - "mobile-app/app/apps/leads.tsx exists and passes tsc --noEmit"
    - "mobile-app/app/apps/tickets.tsx exists and passes tsc --noEmit"
    - "mobile-app/app/(tabs)/apps.tsx dynamically gates Enterprise Super-App modules via useAppStore mobileBootstrap"
    - "mobile-app/app/_layout.tsx registers all 4 new Super-App routes and hydrates mobileBootstrap"
  key_links:
    - "apps.tsx reads mobileBootstrap from useAppStore and navigates to /(tabs)/attendance, /apps/projects, /apps/sales, /apps/leads, and /apps/tickets"
    - "_layout.tsx calls hrmsApi.getMobileBootstrap() when token is present and persists via setMobileBootstrap"
---

# Plan 6.4: Mobile Super-App Suites — CRM Leads (`apps/leads.tsx`), Support Tickets (`apps/tickets.tsx`) & Dynamic RBAC Launcher Hub (`(tabs)/apps.tsx` + `_layout.tsx`)

<objective>
Complete the remaining two WorkDo mobile app suites (**CRM Lead Management** & **Support Ticket Helpdesk**), wire all 5 consolidated WorkDo Super-App suites into the dynamic tenant RBAC launcher inside `app/(tabs)/apps.tsx`, and register routes + bootstrap hydration inside `app/_layout.tsx`.

Purpose: Finish consolidating all 5 WorkDo mobile apps into Master HRMS's single Expo Super-App with dynamic tenant RBAC module loading and zero TypeScript errors.
Output: `leads.tsx`, `tickets.tsx`, upgraded `(tabs)/apps.tsx` and `_layout.tsx`, verified via `npm --prefix mobile-app run typecheck`.
</objective>

<context>
Load for context:
- mobile-app/AGENTS.md
- .agents/skills/vercel-react-native-skills/SKILL.md
- mobile-app/services/hrms-api.ts
- mobile-app/store/app-store.ts
- mobile-app/app/(tabs)/apps.tsx
- mobile-app/app/_layout.tsx
- mobile-app/components/ui/screen-header.tsx
- mobile-app/components/ui/app-card.tsx
</context>

<tasks>

<task type="auto">
  <name>Build mobile-app/app/apps/leads.tsx (WorkDo CRM Lead Management Mobile Suite)</name>
  <files>mobile-app/app/apps/leads.tsx</files>
  <action>
    Create `mobile-app/app/apps/leads.tsx`:
    1. Use `SafeAreaView`, `<OfflineBanner />`, and `<ScreenHeader title="CRM Leads Pipeline" subtitle="Capture, qualify & convert deals on the go" />`.
    2. Hoist `Intl.NumberFormat` currency formatter outside components.
    3. Fetch leads via `useQuery(['mobile-leads'], hrmsApi.getMobileLeads)`.
    4. KPI strip (`Total Leads`, `Pipeline Value`, `Won Deals`), horizontal stage filter pills (`All`, `New`, `Qualified`, `Proposal`, `Won`, `Lost`), and search input.
    5. Render leads using `@shopify/flash-list` (`FlashList`) with a `React.memo`-wrapped `LeadRow` using `StyleSheet.create`, Lucide icons ONLY (ZERO raw emojis), deal value, company/contact, stage `<AppBadge>`, one-tap `Pressable` actions using `Linking.openURL` (`tel:...`, `mailto:...`, `https://wa.me/...` safely sanitized), and one-tap **Advance Stage** (`new` -> `qualified` -> `proposal` -> `won` via `hrmsApi.updateMobileLeadStage`).
    6. Native `<Modal presentationStyle="pageSheet" animationType="slide">` **New Lead** modal (title, contactName, company, email, phone, deal value, source) submitting to `hrmsApi.createMobileLead`.
    AVOID: Raw `TouchableOpacity`, falsy `&&` rendering, inline style objects inside list items, or raw emojis.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>leads.tsx renders cleanly with FlashList and passes tsc --noEmit.</done>
</task>

<task type="auto">
  <name>Build mobile-app/app/apps/tickets.tsx (WorkDo Support Ticket Mobile Suite)</name>
  <files>mobile-app/app/apps/tickets.tsx</files>
  <action>
    Create `mobile-app/app/apps/tickets.tsx`:
    1. Use `SafeAreaView`, `<OfflineBanner />`, and `<ScreenHeader title="Support Tickets" subtitle="Helpdesk queue, SLA status & instant replies" />`.
    2. Fetch tickets via `useQuery(['mobile-tickets'], hrmsApi.getMobileTickets)`.
    3. KPI strip (`Open`, `In Progress`, `High Priority`, `Resolved`), horizontal status filter pills (`All`, `Open`, `In Progress`, `Resolved`), and search input.
    4. Render tickets using `@shopify/flash-list` (`FlashList`) with a `React.memo`-wrapped `TicketRow` displaying ticket subject, category, priority & status `<AppBadge>`, SLA indicator, and tap-to-open **Ticket Detail & Reply Modal** (`hrmsApi.replyMobileTicket`).
    5. Native `<Modal presentationStyle="pageSheet" animationType="slide">` **Create Ticket** modal (subject, category, priority selector, description) submitting to `hrmsApi.createMobileTicket`.
    AVOID: Raw `TouchableOpacity`, falsy `&&` rendering, or raw emojis.
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>tickets.tsx renders cleanly with FlashList and passes tsc --noEmit.</done>
</task>

<task type="auto">
  <name>Upgrade app/(tabs)/apps.tsx with dynamic RBAC Super-App Launcher and wire bootstrap + routes in app/_layout.tsx</name>
  <files>mobile-app/app/(tabs)/apps.tsx, mobile-app/app/_layout.tsx</files>
  <action>
    1. Read `mobile-app/app/(tabs)/apps.tsx` and `mobile-app/app/_layout.tsx` completely before editing.
    2. In `mobile-app/app/_layout.tsx`:
       - Add `<Stack.Screen name="apps/projects" />`, `<Stack.Screen name="apps/sales" />`, `<Stack.Screen name="apps/leads" />`, and `<Stack.Screen name="apps/tickets" />` right alongside the existing `apps/*` screens.
       - Add a clean `useEffect` that hydrates `hrmsApi.getMobileBootstrap()` and stores it via `setMobileBootstrap(...)` whenever `hydrated && token && isOnline` (failing softly when offline so cached `mobileBootstrap` stays intact).
       - Upgrade the NetInfo reconnect sync handler to prefer `hrmsApi.syncOfflinePunchesV2(pending)` with graceful fallback to `hrmsApi.syncOfflinePunches(pending)`.
    3. In `mobile-app/app/(tabs)/apps.tsx`:
       - Subscribe minimally to `mobileBootstrap` from `useAppStore` (`useAppStore((s) => s.mobileBootstrap)`) plus fetch/refresh `getMobileBootstrap` via TanStack Query so pull/focus stays live.
       - Add a prominent **`Enterprise Super-App Suites`** card section right below the Quick Productivity Hub showcasing the 5 WorkDo consolidated mobile apps (`Attendance`, `Projects`, `Field Sales`, `CRM Leads`, `Support Tickets`) dynamically filtered by `mobileBootstrap.enabledModuleKeys` (defaulting safely to `attendance` + `tickets` when bootstrap is unavailable so unauthorized Sales/Leads/Projects never flash for restricted roles!), showing role badge counts (`badgeCount`) and a `Refresh Modules` pill.
       - Preserve 100% of existing Quick 5 Productivity Apps (`Chat`, `Calendar`, `Task`, `Reminder`, `To-Do`) and all 4 ESS categories (`Attendance & Shifts`, `Payroll, Tax & Benefits`, `Performance, Learning & Careers`, `Assets, Documents & Support`).
       - Verify ZERO raw emojis across all modified files.
    AVOID: Breaking any existing Quick 5 testIDs (`apps-quick-*`) or ESS routes (`/ess/*`).
  </action>
  <verify>npm --prefix mobile-app run typecheck</verify>
  <done>All 4 new mobile routes are registered, dynamic RBAC bootstrap gates the 5 Super-App suites cleanly, and mobile-app typecheck exits 0.</done>
</task>

</tasks>

<verification>
After all tasks, verify:
- [ ] `npm --prefix mobile-app run typecheck` exits 0 with 0 errors
- [ ] All 4 mobile screens use `FlashList`, `Pressable`, `StyleSheet.create`, Lucide icons, and 0 raw emojis
- [ ] Dynamic tenant RBAC gating hides unpermitted Sales/Leads/Projects cards on `(tabs)/apps.tsx`
</verification>

<success_criteria>
- [ ] All tasks verified
- [ ] Must-haves confirmed
</success_criteria>
