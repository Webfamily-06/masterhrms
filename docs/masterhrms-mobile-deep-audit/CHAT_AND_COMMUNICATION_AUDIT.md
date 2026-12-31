# MasterHRMS — Chat & Communication Module Deep Forensic Audit

- **Audit Baseline Commit:** `c91248da` (HEAD of `main`)
- **Audit Mode:** Read-Only Forensic Source Verification (No source code modified)
- **Scope Inspected:**
  - **Mobile (`mobile-app/`):** `app/apps/chat.tsx`, all 12 screens under `app/chat/` (`index.tsx`, `[threadId].tsx`, `info/[threadId].tsx`, `new-chat.tsx`, `create-group.tsx`, `forward.tsx`, `media-preview.tsx`, `attachment-viewer.tsx`, `location-picker.tsx`, `power-tools.tsx`, `pre-call.tsx`, `preferences.tsx`), `components/chat/*`, `components/calling/*`, `services/{chat-api,chat-realtime,webrtc-engine,push-notifications}.ts`, `store/{chat-store,chat-media-staging,chat-viewer-store}.ts`, `utils/external-links.ts`, `app.json`, `package.json`, `plugins/withDynamicIslandLiveActivity.js`, `android/app/src/main/java/com/masterhrms/app/`.
  - **Web (`CMS/`):** `src/app/(workspace)/{apps,hr,me,tenant,vendor}/chat/*`, `src/components/chat/{unified-chat-app,location-picker-dialog,location-message-card,chat-power-tools,chat-preferences-popover,whatsapp-attachments-grid,multi-participant-meeting-dialog}.tsx`, `src/components/maps/hrms-maps.tsx`, `src/context/incoming-call-context.tsx`, `src/lib/socket.ts`.
  - **Backend (`server/`):** `src/index.ts:1047-1051,1109`, `src/routes/{chat,chat-extensions,call,push,pusher}.routes.ts`, `src/services/{chat,incoming-call-push,native-push-dispatcher}.service.ts`, `src/cron/chat-scheduled-messages.ts`, and `prisma/schema.prisma` (`ChatMessage`, `ChatGroup`, `ChatGroupMember`, `ChatReadReceipt`, `ChatConversationPin`, `ChatConversationPreference`, `ChatUserPresence`, `ChatMediaBlob`, `ChatPushSubscription`, `Call`, `CallParticipant`, `CallEvent`, `CallHistoryRecord`).

---

## 1. Executive Summary & Overall Classification

Chat & Communication is the **strongest native module** in MasterHRMS Mobile (`12` dedicated screens, `98` verified API calls in `chat-api.ts`, dual Socket.IO + Pusher transport, WebRTC 1:1 & group calling, and rich power tools), **yet it is NOT production-complete**. Forensic inspection exposed **critical functional breaks (`F5`)**, **UI-only/no-op stubs (`F3`)**, and **missing native mobile infrastructure (`F7`)** across maps/location sharing, cross-platform voice notes, group read receipts, chat pagination, disappearing messages, and iOS/Android native calling/VoIP.

| Chat Capability Area | Web (`CMS/`) Status | Mobile (`mobile-app/`) Status | Official Classification (F1–F8) | Priority |
|---|---|---|---|---|
| 1:1 Direct Messaging & Group Management (Core Text, Replies, Edit, Delete, Reactions, Forward, Pins, Polls) | Full | Strong core; missing Group Delete button, member pagination, and Unarchive/Unrestrict toggle | **F2 – Partially Functional** | P2 |
| Google Maps / Interactive Map Preview & Location Picker | Embedded Google Maps `<iframe>` + URL/lat-lng parser + editable label/coords | **Zero map SDK on iOS/Android**; static blank tinted box; no URL/lat-lng paste parser | **F6 / F7 – Missing Native Map** | P1 |
| Live Location Sharing | Static flag stub (`isLive: true`, no streaming updates) | Sends stripped `liveUntil`; bubble hides `livePill` AND hides message text -> indistinguishable from static pin | **F3 – UI Only / Static Stub** | P1 |
| External Maps Deep-Linking (`Apple Maps` / `Google Maps`) | Opens `maps.google.com` | Native `maps://`, `comgooglemaps://`, `geo:` launch works cleanly | **F1 – Fully Functional** | — |
| Image & Document Attachments (Upload, ACL, Signed Download, Preview) | Full (30 MB / 10 files, HMAC signed download) | Works cleanly via `apiUpload('/api/chat/upload')` & `media-preview.tsx` | **F1 – Fully Functional** | — |
| Video Attachments | Full inline player + thumbnail | Full-screen `expo-video` works, but bubble passes `.mp4`/`.mov` URL to `<Image>` -> broken blank thumbnail | **F5 – Broken Functionality** | P2 |
| Voice Notes (Record, Playback, Cross-Platform Sync) | Records `audio/webm;codecs=opus`; sends `voiceNote.durationSeconds` | Sends/reads `voiceNote.duration` (cross-platform `0:00` bug); hardcodes `.m4a` on download -> **Web->iOS playback crashes** | **F5 – Broken Functionality** | P1 |
| Voice Note Transcription ("Transcribe") | Server stores transcript text | Mobile hardcodes `'Voice message transcription saved'` literal without running STT | **F3 – UI Only / Fake Stub** | P2 |
| 1:1 Message Delivery & Read Status | Distinct `Check` (sent), muted `CheckCheck` (delivered), colored `CheckCheck` (read) | Uses identical `checkmark.circle.fill` icon for both `delivered` & `read` (tint change only); double-fires `emitRead` | **F2 – Partially Functional** | P2 |
| Group "Seen By" Read Receipts Roster | Renders per-message `seenBy` popover | `[threadId].tsx:148-156` discards `res.seenBy` -> `MessageRosterSheet` **ALWAYS displays `"No Read Receipts Yet"`** | **F5 – Broken Functionality** | P1 |
| Chat History Pagination & In-Thread Search | Cursor pagination + scroll to search match | **12s/3s `useQuery` refetch wipes out loaded older pages**; search highlights without calling `scrollToIndex`; no Hub Global Search button | **F5 – Broken Functionality** | P1 |
| Real-Time Sync (Socket.IO + Pusher) | Socket disabled cleanly when `NEXT_PUBLIC_SOCKET_URL` absent; Pusher active | Infinite Socket.IO 404 reconnect loop on serverless; typing dead on Pusher-only; double-invalidation on events without `id` | **F2 – Partially Functional** | P1 |
| Push Notifications (Chat Messages) | VAPID Web Push + Service Worker | Expo/FCM push works; direct APNs fallback unconditionally fails on server; cold-start auth race on tap | **F2 – Partially Functional** | P1 |
| Incoming Calls (iOS CallKit / PushKit VoIP & Android Native CallStyle / Foreground Service) | Web Audio/Video WebRTC + Screen Share + Recording | `app.json` declares `"voip"` with **ZERO CallKit/PushKit** (App Store rejection risk); Android `MasterHrmsCallNative`, `.ChatBubbleActivity`, `.NotificationActionReceiver` **do not exist**; ongoing Android call notif returns early (no-op); no Call Recording | **F5 / F7 – Broken / Missing Native** | P0 |
| Disappearing Messages (TTL Auto-Expiry) | Saves `disappearingTtlSeconds` only; never sets/purges `expiresAt` | Same backend no-op + UI fails to hydrate saved TTL (`ttl` initializes to `null`) | **F3 – UI Only / Backend No-Op** | P2 |
| Archive / Restrict Conversation | Archive/Unarchive & Restrict/Unrestrict | Mobile `preferences.tsx:266-277` sends `{ isArchived: true }` / `{ isRestricted: true }` only — **one-way trap** | **F5 – Broken Functionality** | P2 |
| Scheduled Messages & Meeting Scheduling | Custom date/time picker + cron delivery + Upcoming Meetings Sync Bar | Fixed 3 presets only (`+1h`, `+3h`, `Tomorrow`); `UpcomingMeetingsSyncBar` not rendered in `chat/index.tsx` (despite API existing) | **F2 – Partially Functional** | P3 |

---

## 2. Detailed Forensic Analysis (Sub-Features A–H)

### A. Google Maps & Interactive Map Integration (Web vs. Mobile)
- **Web (`CMS/`):**
  - Installs `leaflet` (`^1.9.4`), `react-leaflet` (`^5.0.0`), and `maplibre-gl` (`^6.23.1`) (`CMS/package.json:71,75,86`) for interactive Field Operations maps (`CMS/src/components/maps/hrms-maps.tsx:1-45`).
  - For Chat location picking and message rendering, Web embeds an interactive Google Maps `<iframe>` (`https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`) in `CMS/src/components/chat/location-picker-dialog.tsx:212-214,335-343` and `CMS/src/components/chat/location-message-card.tsx:90-108`.
- **Mobile (`mobile-app/`):**
  - **Zero map SDK or WebView package installed:** `mobile-app/package.json` includes only `expo-location` (`~58.0.24`, line 34). Neither `react-native-maps`, `expo-maps`, `@maplibre/maplibre-react-native`, nor `react-native-webview` exists.
  - `mobile-app/app/chat/location-picker.tsx:28-69` (`LocationMapStage`): Renders a Google Maps `<iframe>` **only** when `Platform.OS === 'web'`. On native iOS and Android, it renders a static tinted container (`nativeMapBox`) containing a pin icon, coordinate text, and an external `"Preview in Apple Maps"` / `"Preview in Google Maps"` button — **no map tile, no interactive pan/zoom, no drag-to-pin**.
  - `mobile-app/components/chat/message-bubble.tsx:46-84` (`GoogleMapPreview`): Same limitation — `<iframe>` on Web, static flat tinted box (`nativeMapPlaceholder`) with coordinates on iOS/Android.

### B. Location Sharing — End-to-End Schema, Parsing, Live Stub & Deep-Linking
- **Backend (`server/src/routes/chat.routes.ts:4359-4445`, `server/src/services/chat.service.ts:1141-1174,1380-1399`):**
  - `GET /api/chat/location/search?q=...` and `GET /api/chat/location/reverse?lat=...&lng=...` proxy OpenStreetMap Nominatim with a 5-second timeout.
  - `POST /api/chat/messages` validates `location` and persists `eventType: "location"` + `eventMetadata: { latitude, longitude, placeName, address, accuracyMeters, isLive, durationMinutes, mapsUrl }` on `ChatMessage`.
- **Verified Payload Schema Mismatch:**
  - **Mobile (`mobile-app/app/chat/location-picker.tsx:235-243`) sends:** `{ latitude, longitude, placeName, address, isLive, liveUntil: new Date(Date.now() + 3600000).toISOString() }` — **omits `accuracyMeters` and `durationMinutes`**, and backend (`chat.service.ts:1164-1173`) **silently strips `liveUntil`**!
  - **Web (`CMS/src/components/chat/location-picker-dialog.tsx:222-230`) sends:** `{ latitude, longitude, placeName, address, accuracyMeters, isLive, durationMinutes: 60 }`.
- **Web Capabilities Missing on Mobile Location Picker:**
  - Web parses pasted Google Maps URLs (`@lat,lng`, `?q=lat,lng`) and raw coordinate pairs (`13.0827, 80.2707`) (`location-picker-dialog.tsx:64-93`) and provides editable `placeName`, `latitude`, and `longitude` inputs (`:359-407`). Mobile (`location-picker.tsx:184-213`) only runs text search via `/location/search` + `Location.geocodeAsync` with no manual coordinate/label edit or URL paste parser.
- **Broken Live Location UX & Static-Only Backend Stub:**
  - **Mobile Bubble Hides Live Indicator (`mobile-app/components/chat/message-bubble.tsx:338-385,457,656`):** `styles.livePill` is declared at line 656 but **never rendered** in JSX. Worse, line 457 hides `message.content` whenever `message.location` is truthy (`{message.content && !message.location ? ... : null}`), suppressing the `"Live Location (1h): ..."` caption as well. Mobile users cannot distinguish live vs. static location messages.
  - **No Real-Time Location Streaming on Any Platform (`F3`):** Neither Web nor Mobile sends periodic coordinate updates for a live location message; no backend endpoint updates an active location message's coordinates; no Socket/Pusher `location:update` event exists.
- **External Maps Deep-Linking (`mobile-app/utils/external-links.ts:127-191`, `mobile-app/app.json:22-23`):**
  - Properly configured (`maps` and `comgooglemaps` in `ios.infoPlist.LSApplicationQueriesSchemes`); iOS falls through `maps://?ll=...` -> `maps.apple.com` -> `comgooglemaps://` -> Google Maps web; Android launches `geo:${lat},${lng}?q=...` -> web fallback. **Verified `F1`.**

### C. Image, Video, Voice Note & Document Attachments
- **Upload & Download Pipeline (Verified Shared):**
  - `POST /api/chat/upload` (`server/src/routes/chat.routes.ts:3532-3739`) -> Multer memory buffer -> `MediaService.uploadMedia()` -> `MediaFile` (`isPublic: false`) + `FileAcl` + `MediaUsage` + HMAC-SHA256 signed download URLs (`ChatService.signAttachmentDownloadUrl`, 3600s TTL, `chat.service.ts:569-581`).
  - Limits match across Mobile (`chat-composer.tsx:41-42`), Web, and Backend (`chat.service.ts:20-21`): **30 MB/file**, **10 files/message**, identical blocked extension list (`.exe`, `.js`, `.env`, `.svg`, `.html`, etc.).
  - `mobile-app/app/chat/media-preview.tsx` provides clean pre-send preview for images (`expo-image`), videos (`expo-video`), and documents with caption and upload progress.
- **Verified Cross-Platform Defects:**
  1. **Voice Note Schema Mismatch (`F5` — P1):** Web sends & reads `voiceNote.durationSeconds` (`CMS/src/components/chat/unified-chat-app.tsx:888,926,7531`), while Mobile sends & reads `voiceNote.duration` (`mobile-app/components/chat/voice-note-controls.tsx:600`, `mobile-app/services/chat-api.ts:127`). Result: Cross-platform Web <-> Mobile voice notes display **`0:00`** duration and broken playback scrubbers.
  2. **Web -> iOS Voice Note Playback Failure (`F5` — P1):** Web records `audio/webm` (`audio/webm;codecs=opus`) (`unified-chat-app.tsx:7277-7285,7505-7506`). Mobile `VoiceNotePlayer.ensureLocalAudioUri` (`mobile-app/components/chat/voice-note-controls.tsx:807`) **hardcodes `.m4a` extension** (`vn_${safeKey}.m4a`) regardless of actual MIME type and feeds WebM/Opus bytes to iOS `AVPlayer` (`expo-audio`), which cannot decode WebM/Opus -> crashes with `"Unable to play voice note"`.
  3. **Fake Voice Transcription Button (`F3` — P2):** `mobile-app/components/chat/voice-note-controls.tsx:988-1002` does NOT run speech-to-text; tapping `"Transcribe"` hardcodes `const note = 'Voice message transcription saved';` and POSTs that dummy literal string to `POST /api/chat/messages/:id/transcribe` (`server/src/routes/chat-extensions.routes.ts:518-555`).
  4. **Broken Video Thumbnails in Chat Bubbles (`F5` — P2):** `mobile-app/components/chat/attachments-grid.tsx:128-140` passes `.mp4`/`.mov` video URLs directly into `<Image source={{ uri }} />` (`expo-image`), rendering a blank tinted box behind the play icon instead of a generated frame thumbnail (full-screen playback in `attachment-viewer.tsx:67-100` uses `expo-video` properly).

### D. Message Delivery Status & Read Receipts
- **Backend (`server/src/services/chat.service.ts:1653-1848`, `chat.routes.ts:3865-3905`):**
  - Properly tracks `deliveredToUserIds`, `deliveryStatus`, and `ChatReadReceipt` (`lastReadAt`), emitting `chat:delivered` and `chat:read` with `seenBy`.
  - `GET /api/chat/conversations/:threadId/messages` returns `{ messages, nextCursor, hasMore, seenBy }` where **`seenBy` is a thread-level property** (not embedded on each individual message).
- **Verified Mobile Defects:**
  1. **Group "Seen By" Roster Permanently Empty (`F5` — P1):** `mobile-app/app/chat/[threadId].tsx:148-156` extracts ONLY `res.messages` and **discards `res.seenBy`**. `chat-realtime-provider.tsx:359-364` handles `chat:read` by invalidating `['chat-messages', tid]`, which again discards `res.seenBy`. Consequently, `MessageRosterSheet(mode: 'seenBy')` (`message-context-sheets.tsx:480-496`) reads `message.seenBy` (always `[]`) and **permanently renders `"No Read Receipts Yet"`**!
  2. **No Visual Distinction Between `delivered` and `read` Ticks (`F2` — P2):** `mobile-app/components/chat/message-bubble.tsx:509-520` renders `checkmark.circle.fill` (single check-in-circle) for BOTH `delivered` and `read`/`seen` (varying only subtle tint from `mutedColor` to `#A5F3FC`), unlike Web's distinct `Check` / muted `CheckCheck` / primary `CheckCheck` + `"Seen (N)"` popover (`unified-chat-app.tsx:10738-10776`).
  3. **Duplicate Read Emissions (`F2` — P3):** `mobile-app/services/chat-realtime.ts:575-580` invokes BOTH `socket.emit('chat:read')` AND `chatApi.markThreadRead(threadId)` unconditionally, double-writing and double-broadcasting read receipts.

### E. Push Notifications for Chat Messages & Incoming Calls (Native VoIP / CallKit / Android)
- **Backend (`server/src/routes/push.routes.ts`, `server/src/services/incoming-call-push.service.ts`, `native-push-dispatcher.service.ts`):**
  - Registers device tokens at `POST /api/notifications/push/device-token`, dispatches chat notifications via Expo/FCM HTTP v1, and sends incoming/cancelled call pushes on channel `incoming_calls`.
- **Verified Critical Mobile Native Defects:**
  1. **P0 — App Store Rejection Risk & Broken Locked-Screen iOS Calls (`F7`):** `mobile-app/app.json:34` declares `"voip"` inside `ios.infoPlist.UIBackgroundModes`, **yet ZERO CallKit / PushKit library** (`react-native-callkeep`, `react-native-voip-push-notification`, or custom Swift `PKPushRegistry`/`CXProvider`) exists in `package.json` or `plugins/`. Apple App Review rejects builds claiming `voip` background mode without CallKit/PushKit usage, and locked/killed iOS devices never ring natively.
  2. **P0 — Missing Android Native Call & Bubble Classes (`F5` / `F7`):** `mobile-app/android/app/src/main/java/com/masterhrms/app/` contains ONLY `MainActivity.kt` and `MainApplication.kt`. `mobile-app/services/push-notifications.ts:38-40,683-695,797-799` expects `NativeModules.MasterHrmsCallNative` for Android `CallStyle` full-screen incoming call intents, foreground call service, Android PiP, and inline reply actions — **none of it exists**. Worse, `presentOngoingCallNotification` (`push-notifications.ts:797-799`) on Android calls the missing native service and immediately `return;`s, so **Android displays NO ongoing call notification at all**. Meanwhile, `plugins/withDynamicIslandLiveActivity.js:46-73` registers non-existent `.ChatBubbleActivity` and `.NotificationActionReceiver` classes in `AndroidManifest.xml`!
  3. **P1 — Direct APNs Tokens Always Rejected (`F5`):** When Expo push token fetch fails on iOS, `push-notifications.ts:264-273` falls back to `tokenType: 'apns'`, which `native-push-dispatcher.service.ts:235-248` **unconditionally fails** (`"Direct APNS delivery requires dedicated platform provider. Use Expo Push Token format."`).
  4. **P1 — Cold-Start Auth Race (`F2`):** `push-notifications.ts:865-955` calls `router.push()` for `CALL_INCOMING` and `CHAT_MESSAGE` taps before session/RBAC hydration finishes (only `actionUrl` defers via `pendingDeepLink`).

### F. Real-Time Message Synchronisation (Socket.IO vs. Pusher)
- **Dual Transport:** Mobile (`mobile-app/services/chat-realtime.ts`) connects BOTH Socket.IO (`:300-335`) and Pusher (`:389-493`) with Hermes `pako.ungzip` (`:55-73`), AppState foreground resume (`:345-366`), NetInfo reconnect (`:369-385`), and `after: latest.id` backfill (`chat-realtime-provider.tsx:107-135`).
- **Verified Defects:**
  1. **Infinite Socket.IO 404 Loop on Serverless (`F2` — P1):** Unlike Web (`CMS/src/lib/socket.ts:27-39`), Mobile (`chat-realtime.ts:302-308`) unconditionally opens Socket.IO to `getApiBaseUrl()` with `reconnectionAttempts: Infinity`, spamming failed WebSocket handshakes indefinitely against Vercel serverless backends.
  2. **Typing Indicators Dead on Pusher-Only Deployments (`F2` — P2):** Both Mobile (`chat-realtime.ts:569-573`) and Web (`unified-chat-app.tsx:8141`) emit typing strictly over Socket.IO with no REST relay endpoint.
  3. **Duplicate Invalidations (`F2` — P3):** `shouldDropDuplicate` (`chat-realtime.ts:229-266`) only deduplicates events carrying `id`/`messageId`/`callId`. Events like `chat:read`, `chat:delivered`, `chat:group_updated`, and `presence:update` fire twice (Socket.IO + Pusher and both `private-user-*` + `private-tenant-*` channels at `:440-441`).

### G. Chat History, Pagination & Search
- **Backend (`chat.routes.ts:3834-3911,4048-4303`):** Proper cursor pagination (`?limit=25&before=<msgId>`), catch-up (`?after=<msgId>`), global search (`GET /api/chat/search`), and in-thread search (`GET /api/chat/messages/:threadId/search`).
- **Verified Mobile Defects:**
  1. **P1 — Paginated Older History Wiped Out Every 3–12s (`F5`):** `mobile-app/app/chat/[threadId].tsx:148-156,212-233` uses plain `useQuery` (`refetchInterval: 12000` connected / `3000` degraded) fetching only the newest 25 messages while `loadOlderMessages()` mutates the same `['chat-messages', threadId]` cache entry. Every 3–12 seconds — OR on any `chat:read`/`chat:delivered`/`chat:message_edited` invalidation — **all loaded older messages are wiped and replaced by the latest 25**!
  2. **P1 — In-Thread Search Never Scrolls to Match (`F5`):** `[threadId].tsx:164-169,200-206,710-740` cycles `searchMatchIdx` and highlights matching bubbles, **but never calls `scrollToIndex`** and cannot jump to matches older than the 25 cached messages.
  3. **P2 — Missing Global Search Button in Chat Hub (`F2`):** `chat/index.tsx:79-135` only filters locally loaded threads; `power-tools?tool=search` exists (`power-tools.tsx:332-423`) calling `GET /api/chat/search`, but no button in `chat/index.tsx` opens it.

### H. Conversations, Power Tools & Calling Parity Gaps
1. **Disappearing Messages 100% Backend & Frontend No-Op (`F3` — P2):** `PATCH /api/chat/conversations/:threadId/disappearing` (`chat-extensions.routes.ts:352-384`) saves `disappearingTtlSeconds`, and `ChatMessage.expiresAt` exists (`schema.prisma:3874`), **but NO code in `chat.service.ts`, `chat.routes.ts`, or `server/src/cron/` ever writes, filters, or purges `expiresAt`**. Mobile `power-tools.tsx:96,582-620` also never hydrates the saved TTL.
2. **One-Way Archive & Restrict Trap (`F5` — P2):** `mobile-app/app/chat/preferences.tsx:266-277` unconditionally sends `{ isArchived: true }` and `{ isRestricted: true }` with **no Unarchive or Unrestrict toggle**.
3. **Missing Group Delete UI & Member Pagination (`F2` — P2):** `chatApi.deleteGroup` (`chat-api.ts:843`) and `chatApi.getGroupMembers` (`:806`) exist but are never wired into `mobile-app/app/chat/info/[threadId].tsx`.
4. **Scheduled Messages & Poll Limits (`F2` — P3):** `power-tools.tsx:182,535-575` restricts scheduling to 3 fixed presets (`+1h`, `+3h`, `Tomorrow`) instead of a custom date/time picker; polls cap at 6 options (`power-tools.tsx:311`) vs. backend's 10 (`chat.service.ts:1322`).
5. **Web-Only Calling & Meeting Features Missing on Mobile:** Call Recording (`F6`, `unified-chat-app.tsx:1137,6857`), Upcoming Meetings Sync Bar in `chat/index.tsx` (`F4`, `chatApi.getUpcomingMeetings()` exists at `chat-api.ts:1376` but is unused in Hub), iOS ReplayKit Broadcast Upload Extension for screen sharing (`F7`), and Mobile Web Chat Export auth header (`F5`, `power-tools.tsx:265-268` calls `Linking.openURL` without Bearer token).
