# MasterHRMS — Mobile App Phased Implementation Roadmap

> **Deliverable #9 (Verified at HEAD `e6e90435`):** Dependency-driven implementation & hardening roadmap reflecting all phases **already completed in `main`** and sequencing the remaining surgical hardening tasks to reach 100% store-release readiness — with **zero backend/database schema changes**.

---

## Execution Guardrails (Non-Negotiable)
1. **Zero Backend/DB Changes:** Reuse existing Express endpoints (`178` route files / `3,437` mounted HTTP handlers), JWT auth, Prisma models, RBAC middleware, and entitlement logic.
2. **Preserve Completed Flows:** Do NOT rebuild `app/index.tsx`, `app/onboarding.tsx` (3 Lottie slides), `app/permissions.tsx`, or working auth/OTP/chat/calling/calendar screens.
3. **No Super Admin Access:** Maintain dual-layer client + backend Super Admin blocking.
4. **Typecheck & Zero-Regression Gate:** Every phase MUST exit with `cd mobile-app && npm run typecheck` = **0 errors** and verified Playwright / physical device checks.

---

## Completed Foundation Phases (Verified Shipped in `e6e90435`)

- [x] **Phase 0 — Security, Tenant Cache Isolation & Mock Removal:** Super Admin blocked on client & server; `/api/v1/auth/me` + `/api/v1/mobile/bootstrap` RBAC/entitlement hydration live; `services/query-client.ts` automatic `(tenantId, userId)` hash partitioning + `clearAllQueryCaches()` on `signOut()`; all 7 mock/fake-save blocks removed from `app/talento/[section].tsx`; `app/system-status.tsx` live (`401`/`402`/`503`/Super Admin).
- [x] **Phase 1 — Role-Aware 5-Tab Navigation & Mode Switcher:** Separate HR (`Dashboard · People · Approvals · Modules · Profile`) & Employee (`Home · Attendance · Requests · Explore · Profile`) 5-tab navigation in `app/(tabs)/_layout.tsx` + 1-tap `HR Workspace ⇄ My ESS` switcher + `expo-glass-effect` Liquid Glass + Android `elevation: 0` glass & non-collapsing sheets.
- [x] **Phase 2 (Core) — Skeleton Library & Dedicated ESS/HR Screens:** Built `components/ui/skeletons.tsx` (10 skeletons), `app/hr/employees/[id].tsx`, `app/sheets/{apply-leave,submit-claim,submit-regularization,profile-change-request,approval-confirm,application-status,confirm-action,date-picker,time-picker}.tsx`, `app/auth/otp.tsx`, `app/chat/media-preview.tsx`, swipable `attachment-viewer.tsx`, and `ApprovalStatusHero`.
- [x] **Phase 3 (Core) — Realtime Calling & Screen Share:** Fixed Pusher `401`, added serverless DB-backed signal/media-state/in-call-chat/call-status relay (`GET /api/calls/:id/signals`), enabled Android 14/15 `MediaProjectionService`, fixed in-call chat keyboard responsiveness, and shrank Android production APK from `179.43 MB` to `35.38 MB` (`arm64-v8a`).

---

## Remaining Hardening Phases (Recommended Next Execution Order)

### Phase A — Micro-Security, RBAC & Super-App Query Hardening *(Priority: P0 — **COMPLETED & VERIFIED**)*
| Task | Target Files | Status | Verified Result |
|---|---|---|---|
| **A.1 Remove Title-String HR Heuristic** | `mobile-app/utils/roles.ts` | **DONE** | Removed `designation` substring fallback; verified HR Intern title negative test (`isHrUser === false`). |
| **A.2 Granular HR Approvals & Talento Guard** | `mobile-app/utils/permissions.ts`, `mobile-app/app/hr/[module].tsx`, `mobile-app/app/hr/index.tsx`, `mobile-app/app/talento/[section].tsx`, `mobile-app/app/sheets/hr-announcement.tsx` | **DONE** | Added `'approvals'` granular permission rule to `HR_MODULE_PERMS`; gated `talento/[section].tsx` `payslipsQuery` with `!isRestrictedHrSection`; gated `sheets/hr-announcement.tsx` with `isHrUser(user)`. |
| **A.3 Deep-Link Perm Guards & TanStack Query Verification for `apps/*`** | `mobile-app/app/apps/{leads,projects,sales,tickets,ticket-detail}.tsx` | **DONE** | Verified all 5 screens already use tenant-partitioned `useQuery<T>`; added `canAccessSuperAppModule()` mount guard, `enabled: moduleAllowed`, and `<EmptyState illustration="permissions" />`. |
| **A.4 Confidential `staleTime: 0, gcTime: 60_000` Parity** | `components/hr/operations-panels.tsx`, `components/hr/talent-org-panels.tsx`, `components/ess/workspace-panels.tsx`, `components/ess/finance-panels.tsx`, `app/ess/[module].tsx`, `app/talento/[section].tsx` | **DONE** | Enforced `staleTime: 0, gcTime: 60_000` on all HR Payroll, ESS Payroll/Tax/Forms/EWA, and HR/ESS POSH queries. Verified `tsc --noEmit` (0 errors) and 55/55 RBAC/security unit assertions passed. |

### Phase B — 100% Domain Skeleton & Error-Recovery Coverage *(Priority: P1 — **COMPLETED & VERIFIED**)*
| Task | Target Files | Status | Verified Result |
|---|---|---|---|
| **B.1 Wire Existing Skeletons & ErrorStates to All HR/ESS/Chat Panels** | `components/hr/{talent-org,operations}-panels.tsx`, `components/ess/{growth,workforce,workspace,finance}-panels.tsx`, `components/chat/chat-list-views.tsx` | **DONE** | Replaced all remaining `<LoadingState />` spinners across all 7 panel files and wired retryable `<ErrorState onRetry />` across all 9 HR panels in `talent-org-panels.tsx`. |
| **B.2 Wire Skeletons & `<ErrorState onRetry />` to All Remaining Screens** | `apps/{calendar,reminders,tasks,todo,leads,projects,sales,tickets,ticket-detail}.tsx`, `chat/{[threadId],info/[threadId],create-group,forward,new-chat,power-tools}.tsx`, `ess/[module].tsx`, `sheets/{apply-leave,calendar-event-form}.tsx`, `talento/{[section],attendance-status}.tsx` | **DONE** | Verified `tsc --noEmit` (0 errors) and 27/27 Phase B files audit (`missingSkeleton=0, missingErrorState=0, leftoverLoadingState=0`). |

### Phase C — Theme Token Polish & `< 50 MB` APK Rebuild with `e6e90435` *(Priority: P1 — **COMPLETED & VERIFIED**)*
| Task | Target Files | Status | Verified Result |
|---|---|---|---|
| **C.1 Replace Remaining Hardcoded Hex Values** | `theme/tokens.ts`, `+html.tsx`, `auth/login.tsx`, `permissions.tsx`, `chat/pre-call.tsx`, `calling/{active-call-views,global-call-overlay}.tsx`, `talento-primitives.tsx`, `approval-status-hero.tsx`, `masterhrms-widgets/{hr,sales-crm}-widgets.tsx` | **DONE** | Added `CallSurfaceTokens`; verified `tsc --noEmit` (0 errors) and `0` hex violations across all 10 target files. |
| **C.2 Rebuild Production Android APK (`v2.0.6`)** | `mobile-app/app.json`, `mobile-app/android/app/build.gradle` | **DONE** | Built `MasterHRMS-v2.0.6-production.apk` (`35.49 MB` < `50 MB`, `versionCode='7'`, `versionName='2.0.6'`, `arm64-v8a`, `https://www.masterhrms.com`); `apksigner verify` V2+V3 PASS; `libjingle_peerconnection_so.so` & `index.android.bundle` verified present. |

### Phase D — Full 9-Persona QA & Android/iOS Store Sign-Off *(Priority: P2 — **PARTIAL / HARDWARE-BLOCKED**)*
| Task | Validation Scope | Status | Verified Result / Blocker |
|---|---|---|---|
| **D.1 RBAC, Deep-Link & Tenant Isolation Matrix (`P1`–`P9`)** | Unit + Playwright Expo Web (`P1` live session, deep-link guards, Dark Mode, Reduce Motion) + live HTTP replay (`P2`–`P9`) | **PARTIAL (Blocked on QA creds)** | **PASSED:** 55/55 RBAC assertions, Tenant A→B `queryKeyHashFn` + `clearAllQueryCaches()`, live P1 Playwright UI + deep-link blocks (`/hr/approvals`, `/sheets/hr-announcement`, `/talento/payroll-detail`, `/apps/leads`, `/apps/sales`), Dark Mode + Reduce Motion (`0` console errors). **BLOCKED:** Live backend login for `P2`–`P9` needs non-locked QA credentials via env vars. |
| **D.2 Physical Android & iOS 26+ Device Verification** | `MasterHRMS-v2.0.6-production.apk` (`35.49 MB`, V2+V3 verified) on Android 12–15 hardware + iOS 26+ Liquid Glass device | **BLOCKED (Hardware)** | **PASSED:** Release APK build & binary verification (`35.49 MB`, `arm64-v8a`, `apksigner` V2+V3, `libjingle_peerconnection_so.so`). **BLOCKED:** `adb devices` = 0 connected Android devices; Windows host cannot run macOS/Xcode iOS 26+ Simulator/device checks. Production sign-off remains OPEN until D.1 live creds & D.2 device checks complete. |
