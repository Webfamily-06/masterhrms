# MasterHRMS — Live Alerts Workflow Deep Forensic Audit

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Audit Mode:** Read-Only Forensic Root-Cause Investigation (No source code modified)
- **Primary Investigation Target:** Complete 12-step Live Alerts lifecycle AND exact root-cause diagnosis of why users cannot close/dismiss Live Alerts across Mobile, Web, and Backend.

---

## 1. Subsystem Inventory — All 6 Alert / Live Alert Channels in MasterHRMS

Forensic discovery shows MasterHRMS has **six distinct alert/notification subsystems** that users encounter as "Live Alerts":

| # | Alert Subsystem | Backend Routes & Services (`server/`) | Prisma Models (`schema.prisma`) | Web Surfaces (`CMS/`) | Mobile Surfaces (`mobile-app/`) |
|---|---|---|---|---|---|
| 1 | **Platform Broadcasts & Global Notifications** (Popups, Banners, Inbox) | `global-notifications.routes.ts`, `super-broadcasts.routes.ts`, `platform-foundation.routes.ts`, `global-notification.service.ts`, `global-notification-queue.service.ts`, `notification.service.ts` | `GlobalNotification` (`:9779`), `GlobalNotificationAudience` (`:9830`), `GlobalNotificationRecipient` (`:9846`), `GlobalNotificationDelivery` (`:9876`), `Notification` (`:6923`), `Setting(key: "platform_broadcasts")` | `PlatformBroadcastBanner.tsx`, `WorkspaceNotificationCenter.tsx`, `realtime-notification-drawer.tsx`, `ui/alert.tsx` | `platform-broadcast-listener.tsx`, `app/sheets/broadcast-popup.tsx`, `store/broadcast-popup-store.ts`, `reanimated-notifications-center.tsx` |
| 2 | **Field Ops Emergency SOS Alerts** | `field-operations.routes.ts:303-378` (`GET/POST /api/v1/field-ops/sos`, `PATCH .../sos/:id/resolve`) | `SosAlert` (`:10097-10114`) | `hr/field/monitoring/page.tsx:52-84,327-400` | `components/ess/field-ops-panel.tsx` (trigger), `components/hr/enterprise-addon-panels.tsx` (`HrFieldOpsPanel`) |
| 3 | **Live Store / Retail Operational Alerts** | `GET /api/platform/notifications/retail-alerts` (`global-notifications.routes.ts:640-733`) | Retail inventory / POS tables | `realtime-notification-drawer.tsx:594-615,725-747` | **Missing (`F6`)** |
| 4 | **OS Dynamic Island / Android Promoted Live Alerts / In-App Capsule** | Local runtime state + push payload triggers | None (ephemeral state) | N/A | `DynamicIslandHost.tsx`, `dynamic-island-store.ts`, `live-activities.ts`, `plugins/withDynamicIslandLiveActivity.js` |
| 5 | **Contextual Floating Status Dock & Toasts** | Local UI store | None | Sonner toasts | `floating-status-dock.tsx`, `floating-dock-store.ts`, `toast-host.tsx` |
| 6 | **Internal Reminders, HR Announcements & Outbound Alert Channels** | `internal-reminders.routes.ts`, `announcements.routes.ts`, `alerts.routes.ts` (Slack/Telegram/WhatsApp/SMS), `ai-business-advisor.routes.ts:69` | `Announcement`, `AnnouncementView`, `AnnouncementAcknowledgement`, `Setting` | `internal-reminders`, `notice-board`, `whatsapp-alerts`, `ai-business-advisor` | `app/apps/reminders.tsx`, `app/sheets/hr-announcement.tsx`, `people-holidays-announcements.tsx` (no WhatsApp rules or AI Advisor resolve UI) |

---

## 2. ROOT-CAUSE FORENSIC ANALYSIS — WHY USERS CANNOT CLOSE / DISMISS LIVE ALERTS

The reported symptom (*"users cannot close/dismiss Live Alerts"*) is NOT a single minor UI glitch. Forensic tracing uncovered **SEVEN INDEPENDENT, CODE-VERIFIED ROOT CAUSES** spanning **iOS UI, Android/Web modal navigation, Backend dismissal/banner logic, Global database timestamp mutation, Legacy JSON storage mismatch, Dynamic Island overlay design, and Live Store/SOS workflows**.

---

### ROOT CAUSE #1 (P0 — CRITICAL | Layer: Mobile iOS UI): Notification/Alert Detail `<Modal>` Has ZERO Close Button & ZERO Backdrop Dismiss — Complete iOS UI Trap (`F5`)
- **Affected Files:**
  - `mobile-app/components/notifications/reanimated-notifications-center.tsx:1544-1620`
  - `mobile-app/components/ui/bottom-sheet-frame.tsx:155-204`
  - `mobile-app/components/ui/header-toolbar.tsx:96-116`
- **Verified Execution Trace:**
  1. Tapping any alert or notification row in `ReanimatedNotificationsCenter` renders a React Native `<Modal visible={Boolean(detailCard)} transparent animationType="slide" onRequestClose={() => setDetailCard(null)}>` (`reanimated-notifications-center.tsx:1544-1554`).
  2. Inside the `<Modal>`, it mounts `<BottomSheetFrame title={detailCard.title} variant="sheet" onClose={() => setDetailCard(null)}>`.
  3. On **iOS**, `BottomSheetFrame` (`bottom-sheet-frame.tsx:155-204`) omits its custom sheet chrome/close header and delegates the close `X` button to Expo Router's `<Stack.Screen>` + `<HeaderToolbar placement="left" items={[{ key: 'close', icon: 'xmark', onPress: onClose }]} />` (which renders `<Stack.Toolbar>`).
  4. **A React Native `<Modal>` has NO Expo Router native `UINavigationBar`!** Consequently, `<HeaderToolbar>` renders **nothing inside the modal** (while mutating the background screen's header instead).
  5. Simultaneously, `styles.modalBackdrop` (`reanimated-notifications-center.tsx:1548`) is a plain non-interactive `<View>` (NOT `<Pressable>`), `modalFooter` (`:1577-1616`) contains **no `"Close"` button**, and iOS devices have no hardware Back button.
- **User Impact:** On iOS, tapping any broadcast alert (`id.startsWith('broadcast:')`) without an `actionUrl` or `requireAcknowledgement` **permanently traps the user** — zero interactive elements call `setDetailCard(null)` (requires force-killing the app).

---

### ROOT CAUSE #2 (P0 — CRITICAL | Layer: Mobile Android/Web/iOS Sheet Navigation): `BroadcastPopupSheet` Ghost-Overlay Trap, iOS Swipe Leak & Cold-Start `canGoBack()` Dead-End (`F5`)
- **Affected Files:**
  - `mobile-app/app/sheets/broadcast-popup.tsx:111-184,255`
  - `mobile-app/components/ui/bottom-sheet-frame.tsx:67,101-116,240-277`
  - `mobile-app/app/_layout.tsx:834-846`
  - `mobile-app/components/notifications/platform-broadcast-listener.tsx:64`
- **Verified Execution Trace (3 Combined Defects):**
  1. **Invisible Full-Screen Trap (Android & Web):** `broadcast-popup.tsx:176-184` renders `<BottomSheetFrame>` **without passing `disableBackdropDismiss={activePopup.dismissible === false}`**. When `dismissible === false` (automatically set by backend whenever `requireAcknowledgement === true` at `global-notification.service.ts:959`), tapping `X`, tapping the dimmed backdrop, or swiping down triggers `BottomSheetFrame.animatedDismiss()` (`bottom-sheet-frame.tsx:101-115`), animating `backdropAlpha -> 0` and sliding the sheet off-screen (`sheetY -> 340`) before invoking `onClose()`. In `onClose()`, `broadcast-popup.tsx:180-183` checks `if (activePopup.dismissible !== false)` -> **does nothing (never calls `router.back()`)!** The `transparentModal` remains mounted invisibly over the entire screen, intercepting touches and freezing the app.
  2. **iOS Native `formSheet` Swipe State Leak:** `_layout.tsx:834-846` registers `sheets/broadcast-popup` with `presentation: 'formSheet'` and omits `gestureEnabled: false`. Swiping down natively on iOS dismisses the sheet without calling `onClose()`, `closePopup()`, or `acknowledgePopup()`. `useBroadcastPopupStore.activePopup` stays non-null forever, causing `PlatformBroadcastListener` (`platform-broadcast-listener.tsx:64`: `if (activePopup) return;`) to silently stop delivering all future alerts while the server never records dismissal.
  3. **Cold-Start Push Dead-End:** `broadcast-popup.tsx:115,123,136,153` wraps `router.back()` inside `if (router.canGoBack())`. When opened directly from a cold-start push tap before a navigation stack exists, `canGoBack()` is `false`, trapping the user on the `"No active announcement selected."` screen (`:148-161`) where the Close button does nothing.

---

### ROOT CAUSE #3 (P0 — CRITICAL | Layer: Backend Business Logic + Web & Mobile Consumers): Acknowledged Mandatory Banners Are Permanently Unclosable on BOTH Web & Mobile (`F5`)
- **Affected Files:**
  - `server/src/services/global-notifications/global-notification.service.ts:959,975`
  - `CMS/src/components/layout/PlatformBroadcastBanner.tsx:238,266,290-291`
  - `CMS/src/components/ui/alert.tsx:76`
  - `mobile-app/components/notifications/reanimated-notifications-center.tsx:558,676-700,799,1011`
- **Verified Execution Trace:**
  1. In `getActivePopupsForUser`, `global-notification.service.ts:959` computes:
     `dismissible: dc.allowDismiss !== false && !dc.requireAcknowledgement`
     Whenever `requireAcknowledgement: true`, **`itemDto.dismissible` is ALWAYS `false` — even AFTER `rec.acknowledgedAt` is recorded in PostgreSQL!**
  2. Line `975` decides whether to return the banner:
     `if (showBanner && (!rec.dismissedAt || !itemDto.dismissible)) { banners.push(itemDto); }`
     Because `!itemDto.dismissible` evaluates to **`true` permanently**, the backend **NEVER stops returning the banner even after the user clicks "Acknowledge & Continue" and both `acknowledgedAt` and `dismissedAt` are populated!**
  3. **Web Consequence:** `PlatformBroadcastBanner.tsx:266` filters via `(feed.banners || []).filter((b) => !b.dismissible || !localDismissed.includes(b.id))` — `!b.dismissible` bypasses `localDismissed` forever. Even more confusingly, `CMS/src/components/ui/alert.tsx:76` renders the `X` close icon whenever `(dismissible || onDismiss)` is truthy, and `PlatformBroadcastBanner.tsx:291` ALWAYS passes `onDismiss={() => void handleDismiss(b)}` -> clicking `X` temporarily hides the DOM node, `handleDismiss` returns early at `:238` without an API call, and the banner snaps back on the next navigation or reload.
  4. **Mobile Consequence:** `hrmsApi.getActivePlatformBroadcasts()` merges `[...popups, ...banners]` into `ReanimatedNotificationsCenter` (`:676-700`) as `broadcast:${b.id}` with `read: false, dismissible: false`. Line `1011` hides `"Remove"`, line `799` skips `markRead` for `broadcast:*`, and line `558` skips it during `"Clear all"` — leaving an unremovable unread alert until `expiresAt`.

---

### ROOT CAUSE #4 (P0 — CRITICAL | Layer: Database Schema + Backend Aggregates + Mobile Storage): Global `updatedAt` Cache-Key Busting Re-Pops Dismissed Alerts Every 2 Minutes (`F5`)
- **Affected Files:**
  - `server/prisma/schema.prisma:9818`
  - `server/src/services/global-notifications/global-notification-queue.service.ts:869-881`
  - `server/src/services/global-notifications/global-notification.service.ts:1215`
  - `mobile-app/store/broadcast-popup-store.ts:21-22,69-78`
  - `mobile-app/components/notifications/platform-broadcast-listener.tsx:46,67-71`
- **Verified Execution Trace:**
  1. `GlobalNotification.updatedAt` uses Prisma `@updatedAt` (`schema.prisma:9818`).
  2. Whenever **ANY user in ANY tenant** reads, dismisses, or acknowledges a `GlobalNotification`, `recordRecipientAction()` calls `GlobalNotificationQueueService.refreshCampaignAggregates(rec.notificationId)` (`global-notification.service.ts:1215`), executing `prisma.globalNotification.update(...)` (`global-notification-queue.service.ts:869-881`). This mutates `GlobalNotification.updatedAt` **globally for every user**.
  3. Mobile `broadcast-popup-store.ts:21-22,71` persists local dismissal ONLY under `keyFor(item) = "${item.id}:${item.updatedAt}"` (never plain `item.id`), and `PlatformBroadcastListener` guards deduplication with `lastPresentedRef.current !== "${b.id}:${b.updatedAt}"` (`:69`).
  4. Combined with `closePopup` calling `hrmsApi.dismissPlatformNotification(current.id).catch(() => {})` fire-and-forget (swallowing network/401 errors) OR `popupFrequency: "once_per_session"` / `"custom"` / legacy broadcasts, **the moment any other user interacts with the campaign, `updatedAt` changes and Mobile's 2-minute poll re-pops the already-dismissed alert!**

---

### ROOT CAUSE #5 (P1 — HIGH | Layer: Backend Legacy Storage + Mobile Local State): Legacy `PlatformBroadcast` (`Setting` JSON) Has Zero Server-Side Dismissal Persistence (`F5`)
- **Affected Files:**
  - `server/src/routes/super-broadcasts.routes.ts:237-274,736-829`
  - `server/src/services/global-notifications/global-notification.service.ts:1129-1156`
  - `mobile-app/components/notifications/reanimated-notifications-center.tsx:533-570`
- **Verified Execution Trace:**
  1. Broadcasts created via `/api/super/broadcasts` are stored inside `Setting(key: "platform_broadcasts")` JSON array — NOT `GlobalNotification` / `GlobalNotificationRecipient`.
  2. Clicking Dismiss on Web (`PlatformBroadcastBanner.tsx:241`) or Mobile (`broadcast-popup-store.ts:69`, `reanimated-notifications-center.tsx:535`) posts to `POST /api/v1/platform/notifications/:id/dismiss`.
  3. `GlobalNotificationService.recordRecipientAction` finds no `GlobalNotificationRecipient` row and falls back to `prisma.notification.deleteMany({ where: { id: params.notificationId } })` (`:1150`), which deletes **0 rows** because mirrored in-app `Notification` rows have their own UUID (`broadcastId` lives in `metadataJson`).
  4. `GET /api/platform/broadcasts/active` (`super-broadcasts.routes.ts:736-829`) performs **zero per-user dismissal filtering** on legacy `Setting` broadcasts.
  5. On Mobile, `reanimated-notifications-center.tsx:533-570` tracks `dismissedIds` in ephemeral React `useState` — wiped on screen unmount AND explicitly reset to `[]` inside `clearAllMutation.onSuccess` (`:567`), causing dismissed legacy alerts to reappear immediately!

---

### ROOT CAUSE #6 (P1 — HIGH | Layer: Mobile Overlay Component + Missing Android Native Module): `DynamicIslandHost` In-App Live Capsule Has ZERO Close/Dismiss Control (`F5` / `F7`)
- **Affected Files:**
  - `mobile-app/components/dynamic-island/DynamicIslandHost.tsx:333-402`
  - `mobile-app/services/live-activities.ts:221-237`
  - `mobile-app/app/chat/preferences.tsx:161-180`
  - `mobile-app/android/app/src/main/java/com/masterhrms/app/`
- **Verified Execution Trace:**
  1. On Android, Web, and Expo Go (where iOS ActivityKit is unavailable), `DynamicIslandHost` renders a persistent floating dark pill over the top safe area (`zIndex: 65`) whenever a shift, break, offline queue, call, or task is active.
  2. The capsule exposes ONLY tap-to-expand and `"Open"` — **ZERO close (`X`) button and ZERO swipe-up/swipe-away dismiss gesture**. Stuck `'running'` tasks or 8-hour active shifts cannot be dismissed from the viewport.
  3. Android's `MasterHrmsLiveActivity` native module (Android 16 Promoted Live Alerts & Bubbles) **does not exist in `mobile-app/android/`** (`live-activities.ts:226` always returns `null`), forcing Android onto the unclosable JS capsule and making `openAndroidLiveUpdateSettings()` / `openAndroidBubbleSettings()` in `chat/preferences.tsx:161-180` silent no-ops.

---

### ROOT CAUSE #7 (P1 — HIGH | Layer: Web Drawer + Mobile HR SOS + Backend Transport): Live Store Alerts Unclosable & Misrouted; Emergency SOS Missing Push, Acknowledge & Realtime (`F4` / `F5`)
- **Affected Files:**
  - `CMS/src/components/realtime-notification-drawer.tsx:594-615,725-747`
  - `server/src/routes/global-notifications.routes.ts:670-727`
  - `server/src/routes/field-operations.routes.ts:327-378`
  - `mobile-app/components/hr/enterprise-addon-panels.tsx:1034-1105`
  - `mobile-app/services/hrms-api.ts:6186-6191`
- **Verified Execution Trace:**
  1. **Web Live Store Alerts:** `/platform/notifications/retail-alerts` returns `href` (`global-notifications.routes.ts:670-727`), but `RealtimeNotificationDrawer` reads `al.linkTo` (`:738`) -> every alert falls back to `/manage-stock?tab=low-stock`. There is **no dismiss/snooze/acknowledge action**, and Mobile has no equivalent (`F6`).
  2. **Emergency SOS Alerts:**
     - `POST /api/v1/field-ops/sos` (`field-operations.routes.ts:351`) emits `broadcastToTenant(tenantId, "field:sos:triggered", { alert })` over **Socket.IO ONLY** — **zero Pusher trigger, zero `NotificationService.createNotification`, zero Expo/FCM push notification**. HR managers on Vercel serverless or Mobile never receive real-time SOS alarms!
     - Mobile `HrFieldOpsPanel` (`enterprise-addon-panels.tsx:1039-1103`) calls `PATCH /api/v1/field-ops/sos/:id/resolve` with empty body `{}` — **cannot Acknowledge** (unlike Web `monitoring/page.tsx:76-83,370`), has **no polling `refetchInterval`** (Web polls 15s), no resolution notes, no map/GPS link, no call button, and calls `employeeDisplayName(al)` (`:1096`) expecting `firstName/lastName` while backend returns `employeeName`.
     - Backend `PATCH /sos/:id/resolve` (`field-operations.routes.ts:365`) has **no Reopen transition** (hardcodes `status === "acknowledged" ? "acknowledged" : "resolved"`).

---

## 3. Complete 12-Step Live Alerts Lifecycle Audit Matrix

| Step | Lifecycle Stage | Backend | Web (`CMS/`) | Mobile (`mobile-app/`) | Official Rating (F1–F8) |
|---:|---|---|---|---|---|
| 1 | **Alert Creation** | Full CRUD for Global Notifications, Legacy Broadcasts, SOS, HR Announcements, Internal Reminders, Outbound Channels (`alerts.routes.ts`) | Super Admin Wizard, HR Announcements, Field Monitoring SOS trigger | ESS SOS trigger (`field-ops-panel.tsx:104`), HR Announcement (`hr-announcement.tsx`), Reminders (`reminders.tsx`) | **F1 – Fully Functional** *(Super Admin creation is `F8` on mobile)* |
| 2 | **Alert Delivery** | Dual Socket+Pusher for `notification:new`/`popup:new`/`notification:ack`; **Socket-only** for `maintenance:updated` & `field:sos:triggered` | `useRealtimeSocket` listens Socket+Pusher; `PlatformBroadcastBanner.tsx:177` Socket-only + 90s poll; SOS polls 15s | **ZERO realtime socket/pusher listeners for alerts/popups/notifs/SOS** (`chat-realtime.ts:75-145`); relies on 2-min poll (`platform-broadcast-listener.tsx:46`); HR SOS has no polling | **F2 – Partially Functional** *(P1 realtime gap)* |
| 3 | **Alert Notification (Push / OS / In-App)** | Expo/FCM + VAPID + Email for Global/Workspace; **ZERO push/in-app notif for SOS**; direct APNs fails | Browser push + Sonner toasts + Header Bell Drawer | Expo/FCM push + tap deep-link (`push-notifications.ts:956-977`); Android native Live/Call modules missing; `FloatingStatusDock` works | **F2 – Partially Functional** |
| 4 | **Alert Details** | `GET /api/v1/platform/notifications/:id` tenant+user scoped | `Dialog` in `WorkspaceNotificationCenter` & `PlatformBroadcastBanner` | **iOS Detail `<Modal>` trapped with zero Close button (RC #1)**; `BroadcastPopupSheet` omits maintenance details & attachments | **F5 – Broken Functionality** *(P0)* |
| 5 | **Acknowledge Action** | `POST .../acknowledge` sets `readAt`, `acknowledgedAt`, `dismissedAt`; SOS `PATCH { status: "acknowledged" }` | Works in Banner/Center/SOS, **but acknowledged banners never hide (RC #3)** | Works in Popup/Detail, **but fails to hide banners (RC #3), swallows API errors, and Mobile HR SOS cannot Acknowledge** | **F5 – Broken Functionality** *(P0)* |
| 6 | **Close / Dismiss Action** | Works only for `GlobalNotificationRecipient`; **no-op for legacy `Setting` broadcasts (RC #5)**; perpetual `!dismissible` banner bug (RC #3) | `Alert` renders `X` even when `dismissible=false`; snaps back on reload; Live Store Alerts unclosable | **7-root-cause failure:** iOS modal trap (RC #1), Android/Web ghost overlay (RC #2), perpetual acknowledged banners (RC #3), `updatedAt` re-pop loop (RC #4), legacy resurrection (RC #5), unclosable `DynamicIslandHost` (RC #6) | **F5 – Broken Functionality** *(P0)* |
| 7 | **Resolve Action** | SOS `PATCH /sos/:id/resolve`, Maintenance lifecycle patch, AI Advisor `POST .../alerts/:id/resolve` | SOS Ack + Resolve + notes (`monitoring/page.tsx:76`); Maintenance transitions | Mobile HR SOS resolves without notes (`enterprise-addon-panels.tsx:1100`); AI Advisor resolve missing (`F6`) | **F2 – Partially Functional** |
| 8 | **Reopen Action** | **Not implemented** for SOS (`field-operations.routes.ts:365`), Global Notifications, or AI Advisor alerts | None (except Super Admin broadcast re-dispatch) | None | **F6 – Missing Feature (Backend + Web + Mobile)** |
| 9 | **Alert History** | Paginated `/platform/notifications/inbox`, `/shared/notifications`, `/field-ops/sos` (last 100) | Paginated Month/Year grouped inbox + Header Drawer + SOS table | Paginated Month/Year + Search + 8 categories (`reanimated-notifications-center.tsx`), plus redundant duplicate fetch in `app/ess/[module].tsx:125-129` | **F2 – Partially Functional** |
| 10 | **Read / Unread Status** | Synced across `Notification` & `GlobalNotificationRecipient` (`notification.service.ts:435-560`) | Full read/unread/clear synced across tabs via `hrms:notifications-sync` | Full read/unread/swipe/clear **except `broadcast:*` skips API (`:799`), `clearAllMutation` fakes success via `Promise.allSettled` (`:539-550`), and Home bell badge reads stale `meDashQuery` (`home/index.tsx:177`)** | **F2 – Partially Functional** |
| 11 | **Role-Based Visibility** | Strict `requireSuperAdmin`, `AudienceResolverService`, `requireFieldManager` (`field-operations.routes.ts:12`), `requireTenantAdmin` (`/api/alerts/*`) | Employee portal hides HR prefs & rewrites `/hr/*` CTAs; Super Admin isolated | `isHrUser` + `canAccessHrModule`/`canAccessEssModule` properly isolate HR/ESS alerts & CTAs | **F1 – Fully Functional** |
| 12 | **Web <-> Mobile Synchronization** | DB-backed for `GlobalNotificationRecipient`; **never emits `notification:read`, `notification:deleted`, or `notification:dismissed` cross-device** | Listens `notification:new` (Socket+Pusher) & `notification:ack` (Socket-only) | **Zero realtime alert/notif/SOS events on mobile bus (`chat-realtime.ts`)**; dismissals delayed up to 2 min (or never for legacy); `updatedAt` busting breaks sync | **F5 – Broken Functionality** *(P0)* |
