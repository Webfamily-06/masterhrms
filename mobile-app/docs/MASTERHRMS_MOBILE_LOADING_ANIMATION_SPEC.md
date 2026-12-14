# MasterHRMS — Mobile Loading, Skeleton, Animation & Performance Specification

> **Phases 7 & 8 Deliverable (Verified at HEAD `e6e90435`):** Complete skeleton loading architecture, lightweight purposeful animation rules, reduced-motion contract, and TanStack Query performance strategy.
> **Empirical Baseline Verified at `e6e90435`:** `components/ui/skeletons.tsx` is built with **10 exported skeletons** and currently wired into **5 core screens + 2 panel modules** (`(tabs)/home`, `(tabs)/attendance`, `(tabs)/requests`, `hr/index`, `hr/employees/[id]`, `finance-panels`, `operations-panels`); **15 data-fetching screens + 5 panel files** still use generic `<LoadingState />` spinners and need skeleton adoption. All **316 TanStack Query call sites** now receive **automatic tenant+user hash partitioning** via `services/query-client.ts` (`queryKeyHashFn`) + `clearAllQueryCaches()` on sign-out.

---

## 1. Existing Animation Stack (Zero New Libraries Required)

Already installed and verified in `mobile-app/package.json` — **do NOT add duplicate animation libraries**:
- **`react-native-reanimated` (`4.7.1`)** + **`react-native-worklets` (`0.13.0`)**: 60/120fps UI-thread springs, shimmer opacity pulses, layout transitions (`FadeIn`, `FadeInDown`, `FadeOut`, `LinearTransition`), scroll-driven interpolations, and `useReducedMotion()`.
- **`react-native-gesture-handler` (`~3.3.0`)**: Interactive tab-bar finger scrubbing, swipe-to-reply in Chat, draggable call PiP.
- **`lottie-react-native` (`~7.5.0`)** + **`lottie-web`**: Preserved 3-slide onboarding JSON animations.
- **`react-native-svg` (`15.16.0`)**: Animated Empty States (`mobile-app/components/empty-states/`) and animated MasterHRMS KPI widget charts (`mobile-app/components/masterhrms-widgets/`).
- **`expo-glass-effect` (`~58.0.6`)**: Native iOS 26+ Liquid Glass (`GlassView`) backdrop materials with Android `elevation: 0` outset `boxShadow` fallback in `components/ui/liquid-glass.tsx`.
- **`expo-haptics` (`~58.0.8`)**: Tactile feedback (`impactLight`, `notifySuccess`, `notifyError`).
- **`components/ui/approval-status-hero.tsx`**: Animated approval/application status motion primitive shared across `sheets/approval-confirm.tsx` and `sheets/application-status.tsx`.

---

## 2. Reusable Skeleton Component Catalog (`mobile-app/components/ui/skeletons.tsx`)

Build a single lightweight `<SkeletonBox width height radius />` primitive using a shared Reanimated opacity pulse (`0.42 ⇄ 0.85`, `duration: 900ms`, `Easing.inOut(Easing.ease)`) colored with `theme.bgSurfaceAlt` (respects Dark Mode and freezes to static `0.6` opacity when `useReducedMotion() === true`).

| Skeleton Component | Geometry & Structure | Target Screens |
|---|---|---|
| `<DashboardKpiSkeleton />` | Hero shift banner (`height: 136`, `Radius.xl`) + 2×2 KPI card grid (`height: 88` each) + 4 quick-action circles | Employee Home, HR Dashboard |
| `<WidgetChartSkeleton />` | Card container (`height: 196`) with header title bar + 7 vertical bar-chart pillars or circular ring placeholder | `NativeMeMasterHrmsDeck`, `NativeHrMasterHrmsDeck`, `NativeFinanceMasterHrmsDeck`, `NativeSalesCrmMasterHrmsDeck`, HR Reports |
| `<EmployeeRowSkeleton count={6} />` | Inset `<GroupedSection>` containing `N` rows: `38×38` avatar circle + 2 text bars (`55%`, `35%`) + 3 trailing `32×32` action icon pills | HR Employees, ESS People Directory, Chat Contacts |
| `<AttendanceLogSkeleton count={5} />` | Summary pill strip (`4` chips) + grouped rows with date badge (`44×44`), check-in/out time bars, and status pill | Attendance Tab, HR Attendance, ESS Timesheets |
| `<ApprovalCardSkeleton count={4} />` | Grouped request rows with avatar, title/date/reason lines, and dual circular action button placeholders | Requests Tab, HR Approvals, HR Leave, HR Payroll Claims |
| `<PayrollSkeleton />` | Net Pay hero card (`height: 118`) + segmented bar + 4 monthly payslip rows with tabular right-aligned amount bars | ESS Payroll, ESS EWA, HR Payroll |
| `<ProfileSkeleton />` | Centered/left `64×64` avatar + 3 identity text lines + 2 grouped preference sections (4 rows each) | Profile Tab, HR Employee Detail |
| `<CalendarSkeleton />` | Month grid card (`7×5` dot cells) + horizontal day-pill scroller (`5` rounded `56×68` tiles) + 3 agenda event rows | Company & Employee Calendar |
| `<ChatThreadSkeleton />` | Alternating incoming (left) and outgoing (right) rounded message bubbles with varied widths (`45%`, `70%`, `58%`) | Chat Inbox, Chat Thread |

---

## 3. Purposeful Lightweight Animation Standards

### 3.1 Approved Motion Tokens (Reuse `mobile-app/theme/tokens.ts` `Motion`)
| Interaction | Animation Pattern | Timing / Physics | Reduced-Motion Fallback |
|---|---|---|---|
| Screen / Tab Content Entrance | `FadeIn.duration(200)` on root container | `200ms` ease-out | Instant (`duration: 0`) |
| Dashboard Card / Section Stagger | `FadeInDown.delay(Math.min(idx * 40, 200)).duration(220)` | Max `200ms` total cap (never delay > 5 items) | Instant mount |
| Chart & Progress Ring Fill | Reanimated `withTiming` from `0 → value` on mount | `450ms` `Easing.out(Easing.cubic)` | Immediate final value |
| Button Press Feedback | Inner scale `1 → 0.96` (`Motion.pressScale`) + `impactLight()` | `90ms` press / `140ms` spring release | Opacity `0.75` only |
| List Row Press | `Pressable` background tint (`theme.bgSurfaceAlt`) — zero opacity fade | Instant native highlight | Same |
| Pull-to-Refresh | Native `RefreshControl` tinted with `theme.brandPrimary` | OS native physics | OS native |
| Modal / Bottom Sheet | Native Expo Router `presentation: 'formSheet'` (`sheetGrabberVisible`) | iOS/Android native sheet spring | OS native |
| Calendar Mode Switch | `FadeIn.duration(200)` + `LinearTransition.springify().damping(18)` | `200ms` | Instant switch |
| Tab Bar Lens & Quick Dock | Existing `LiquidGlassTabBar` spring (`damping: 20, stiffness: 290`) | Already implemented | `withTiming(..., 140)` |

### 3.2 Critical Reanimated Correctness Rule
- **NEVER** combine a Reanimated Layout Animation (`entering={...}` / `exiting={...}`) on the **same `Animated.View`** that also binds an animated `transform` style (`useAnimatedStyle(() => ({ transform: ... }))`). Always place `entering` on an outer `<Animated.View>` and `transform` on an inner `<Animated.View>` (verified fix from MasterHRMS widgets).

---

## 4. Per-Screen Loading & Animation Matrix

| Screen Group | Initial Load | Pull-to-Refresh | Mutation Feedback | Empty / Error |
|---|---|---|---|---|
| Employee Home & HR Dashboard | `<DashboardKpiSkeleton />` (Priority 1) + `<WidgetChartSkeleton />` (Priority 2 deferred) | Native `RefreshControl` | In-place card update + `notifySuccess()` | `<EmptyState>` + inline retry |
| Attendance & Smart Punch | `<AttendanceLogSkeleton />` | Native `RefreshControl` | Live timer tick + badge update + haptic | `<EmptyState illustration="shifts">` |
| Requests & HR Approvals | `<ApprovalCardSkeleton />` | Native `RefreshControl` | Optimistic fade-out row (`FadeOut.duration(180)`) + haptic | `<EmptyState illustration="leave-requests">` |
| HR People & ESS Directory | `<EmployeeRowSkeleton />` | Native `RefreshControl` | Inline spinner on tapped Chat icon while opening thread | `<EmptyState illustration="teams">` |
| Payroll, Payslips & EWA | `<PayrollSkeleton />` | Native `RefreshControl` | Inline status badge + `notifySuccess()` | `<EmptyState illustration="receipts">` |
| Calendar | `<CalendarSkeleton />` | Native `RefreshControl` | Animated day pill scroll + instant query refresh | `<EmptyState illustration="appointments">` |
| Chat & Calling | `<ChatThreadSkeleton />` | Top pagination loader (older messages) | Optimistic bubble + silent background Socket/Pusher sync | `<EmptyState illustration="chat">` |
| Profile & Employee Detail | `<ProfileSkeleton />` | Native `RefreshControl` | Inline saved badge + haptic | `<EmptyState>` |

---

## 5. Phase 8 — Data Loading, Caching & Performance Architecture

### 5.1 Two-Tier Priority Loading (Zero Blank Screens)
1. **Tier 1 (Critical Above-the-Fold — Mount Immediately):**
   - Employee Home: `GET /api/v1/me/dashboard`
   - HR Dashboard: `GET /api/v1/hr/dashboard`
   - Attendance: `GET /api/v1/me/attendance/break` + current month records
2. **Tier 2 (Secondary / Below-the-Fold — Lazy or Tab-Gated):**
   - Animated Widget Decks (`masterhrms-widgets`): `enabled: !primaryQuery.isLoading` (deferred 1 frame after Tier 1 resolves).
   - Segmented Tabs (`Requests`, `HR Modules`, `ESS Modules`): strictly `enabled: activeTab === '<tab>'` so hidden tabs NEVER fire network requests on screen mount.
   - **Remove Eager Full Directory Fetch:** Remove `hrmsApi.getDirectory()` from `(tabs)/home/index.tsx` and use server-side debounced search (`300ms`, `page=1&limit=25`) on HR Employees & People Directory screens!

### 5.2 Tenant-Aware Caching & Privacy Protection
- **Mandatory Query Key Factory (`mobile-app/utils/query-keys.ts`):**
  ```ts
  export const qk = (tenantId: string | null | undefined, userId: string | null | undefined, ...rest: unknown[]) =>
    ['t', tenantId || 'none', 'u', userId || 'anon', ...rest] as const;
  ```
- **Session Teardown:** `signOut()` MUST execute `queryClient.clear()`, disconnect `chatRealtime`, clear `useChatStore`, and wipe SecureStore tokens.
- **Confidential Payroll & PII Rules:**
  - `staleTime: 0` and `gcTime: 60_000` (1 min) on `/me/payroll/*`, `/me/ewa/*`, `/hr/payroll/*`, and `/posh/*` queries so sensitive salary/complaint payloads do not linger in memory.
  - Never persist payslip amounts or employee salaries to `AsyncStorage`.
  - Never display fabricated/default data when an API fails or returns `[]` — always render `<ErrorState onRetry={refetch} />` or `<EmptyState />`.

### 5.3 Polling, Mutation Safety & Offline Discipline
- **No Aggressive Polling:** Only Chat thread falls back to `3000ms` polling when Socket/Pusher is disconnected (`12000ms` when connected); all other HRMS screens rely on `staleTime` (`2 min` default), pull-to-refresh, `focus` refetch, and targeted post-mutation `invalidateQueries`.
- **Duplicate-Submission Prevention:** Disable submit buttons via `mutation.isPending`, attach idempotency UUIDs (`offlineClientUuid`) on attendance punches, and handle HTTP `409 ALREADY_DECIDED` cleanly on approvals.
- **Offline Capabilities (Aligned Strictly with Existing Backend):**
  - Attendance Check-In / Check-Out queues locally in `useAppStore.offlineQueue` (up to `maxQueueSize: 50` from `/api/v1/mobile/bootstrap`) and auto-syncs via `POST /api/v1/mobile/sync-offline-punches` on `NetInfo` reconnect.
  - Non-offline mutations (Leave Apply, Approvals, Payroll, Calendar Create) disable submit cleanly with an inline `"Offline — reconnect to submit"` banner rather than faking success.
