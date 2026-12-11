# MasterHRMS — Global Notification & Communication System Forensic Audit

**Audit Date:** 2026-12-11  
**Scope:** Backend (`server/`), Web CMS (`CMS/`), Mobile App (`mobile-app/`), Database (`server/prisma/schema.prisma`), Realtime & Push Infrastructure  
**Target Super Admin Route:** `/super/notifications`

---

## 1. Executive Assessment

MasterHRMS already has strong foundational primitives for per-user in-app notifications, Socket.IO + Pusher dual realtime delivery, Web Push (VAPID RFC 8291/8292), Native Mobile Push (Expo Push + FCM HTTP v1), durable Email Outbox (`EmailOutboxService`), Media storage (`MediaService`), Managed Scheduler (`ManagedSchedulerService`), and Super Admin audit logging (`superAuditMiddleware`).

However, the current `/super/notifications` broadcast module (`server/src/routes/super-broadcasts.routes.ts`) stores broadcasts as a flat JSON array in `settings(scope='PLATFORM', key='platform_broadcasts')`, dispatches fan-out inline, lacks relational recipient/delivery/acknowledgement tracking, lacks server-side popup frequency rules, lacks department/role/individual audience resolution and recipient preview, lacks a dedicated Maintenance Announcement lifecycle separate from maintenance lockout, lacks a tenant-scoped Wishes engine, and lacks an enterprise delivery analytics & retry subsystem.

---

## 2. Existing Reusable Infrastructure (Empirically Verified)

### A. Backend (`server/`)
| Layer | Verified File / Model | Existing Capabilities | Reuse Decision |
| --- | --- | --- | --- |
| **Database Models** | `server/prisma/schema.prisma` | `Notification` (`notifications` table, tenant+user indexed), `NotificationTemplate` (tenant-scoped event templates), `Tenant`, `User`, `UserRole` (`AppRole`), `WorkspaceRole`, `UserRoleAssignment`, `Department`, `Branch`, `Employee` (`dateOfBirth`, `joinedAt`), `Setting`, `OutboxEvent`, `AuditLog` | **Reuse** `Notification` for user inbox rows; **Add** normalized `GlobalNotification*` relational tables for campaigns, audience rules, recipients, channel deliveries, templates, maintenance metadata, and tenant wishes preferences. |
| **Prisma Multi-Tenancy** | `server/src/prisma.ts`, `server/src/context/tenant-context.ts` | `rawPrisma` for platform/global queries; `prisma` (`prismaProxy`) for tenant-scoped workspace isolation | **Follow strictly.** Use `rawPrisma` for global Super Admin orchestration and explicit `tenantId` scoping for every tenant/user query. Never introduce a second tenant mechanism. |
| **Auth & Audit Guards** | `server/src/middleware/auth.ts`, `server/src/lib/super-audit.ts` | `requireAuth`, `requireSuperAdmin`, `superAuditMiddleware(module)` | **Reuse** on all `/api/v1/super/notifications*` & `/api/super/broadcasts*` endpoints. |
| **In-App + Dual Push** | `server/src/services/notification.service.ts` | Persists `Notification`, emits Socket.IO `notification:new` + Pusher `notification:new`, dispatches Web Push (`VapidService`) and Native Push (`NativePushDispatcher`) with `imageUrl` propagation | **Reuse & extend** with compact versioned push payloads (`payloadVersion: "2.0"`), explicit per-channel dispatch results, and realtime events (`popup:new`, `maintenance:updated`, `notification:ack`). |
| **Native Push Transport** | `server/src/services/native-push-dispatcher.service.ts`, `native-push.store.ts`, `routes/push.routes.ts` | Supports Expo Push (`exp.host/--/api/v2/push/send` with `richContent.image` + `mutableContent: true`) and FCM HTTP v1 (`FcmHttpV1Client`, OAuth2 JWT assertion, Android `notification.image`, iOS `aps.mutable-content: 1` + `fcm_options.image`). `FIREBASE_ENABLED=SET` and `FIREBASE_SERVICE_ACCOUNT_JSON=SET` verified in `server/.env`. | **Reuse.** Expose live provider health (configured vs unconfigured) in Settings & Delivery Channels without faking delivery receipts. |
| **Web Push Transport** | `server/src/services/vapid.service.ts`, `push-subscription.store.ts`, `CMS/public/sw.js` | RFC 8291/8292 Web Push + Service Worker `image` display and notification click deep-linking | **Reuse.** |
| **Email Outbox** | `server/src/services/email-outbox.service.ts`, `factories/mailer.factory.ts` | Durable DB `OutboxEvent` queue, idempotency key deduplication, exponential backoff retries, dynamic SMTP settings (`SMTP_HOST/PORT/USER/PASS` set in `server/.env`) | **Reuse** when Email channel is explicitly enabled & verified. |
| **Media Upload & Storage** | `server/src/services/media/media.service.ts`, `middleware/uploads-security.middleware.ts` | Magic-byte image validation (`MediaService.validateImageBuffer`), local disk + DB blob persistence + R2/Supabase adapters; `platform/broadcasts/` whitelisted in `PUBLIC_UPLOAD_PREFIXES` | **Reuse** for JPG/JPEG/PNG/WebP uploads (6 MB limit), unique storage keys, preview/replace/remove. |
| **Managed Scheduler** | `server/src/services/scheduler/managed-scheduler.service.ts`, `server/src/index.ts` | Persistent job registry, interval & daily schedules, exponential backoff, dead-letter status, manual trigger API | **Reuse** to register: (1) scheduled broadcast & expiry sweep, (2) failed delivery retry worker, (3) maintenance lifecycle state sync, and (4) opt-in tenant wishes daily sweep. |
| **Maintenance Lockout** | `server/src/middleware/maintenance.ts` | Enforces HTTP 503 lockout only when `system.maintenance_mode` or `system-platform-settings` explicit toggle is active, with Super Admin bypass | **Keep strictly separate.** Maintenance announcements in `/super/notifications` NEVER toggle `maintenanceMode` lockout automatically. |

### B. Web CMS (`CMS/`)
| Area | Verified File | Existing State | Gap to Address |
| --- | --- | --- | --- |
| **Super Admin Page** | `CMS/src/app/super/notifications/page.tsx` | Single-form broadcast composer with presets, image upload, basic audience (`all/plans/tenants`), role filter (`all/hr/employee/admin`), live preview | Upgrade into full **12-KPI, 10-Section Enterprise Dashboard** (`Overview`, `Create Notification` 5-step wizard, `All Notifications`, `Scheduled`, `Maintenance Announcements`, `Popup Announcements`, `Wishes & Greetings`, `Delivery Reports`, `Templates`, `Settings`). |
| **Banner & Popup Host** | `CMS/src/components/layout/PlatformBroadcastBanner.tsx` | Polls `/platform/broadcasts/active`; stores dismissals only in `localStorage` | Upgrade to server-backed `/api/v1/platform/notifications/popups/active`, sequential popup queue, frequency rules (`once_per_user`, `once_per_session`, `every_login_until_acknowledged`, `until_expiry`, `custom`), server `acknowledge`/`dismiss`, and realtime Socket.IO/Pusher updates. |
| **Notification Drawer & Inbox Pages** | `CMS/src/components/realtime-notification-drawer.tsx`, `CMS/src/app/(workspace)/me/notifications/page.tsx`, `CMS/src/app/(workspace)/hr/notifications/page.tsx` | Reanimated drawer (`Notifications | Insights`), basic `/me/notifications` and `/hr/notifications` list views | Add search, full category filters (`All`, `Unread`, `Announcements`, `Maintenance`, `HR`, `Wishes`, `Emergency`, `Archived`), detail drawer/modal with attached image + CTA + Acknowledge button, personal dismiss/delete, pagination. |

### C. Mobile App (`mobile-app/`)
| Area | Verified File | Existing State | Gap to Address |
| --- | --- | --- | --- |
| **Push Client & Channels** | `mobile-app/services/push-notifications.ts`, `mobile-app/services/permissions.ts`, `mobile-app/app.json` | Registers Expo/FCM/APNs tokens via `POST /api/notifications/push/device-token`, revokes on logout via `DELETE`, sets `default` & `incoming_calls` Android channels, `google-services.json` & `GoogleService-Info.plist` configured, `UIBackgroundModes: ["audio","voip","remote-notification"]`. | Add dedicated Android channels (`announcements`, `maintenance`, `emergency`), token refresh listener (`addPushTokenListener`), compact `notificationId` tap resolution via authenticated API (validating tenant/auth/expiry before routing), and Notification Service Extension documentation for iOS rich image push. |
| **In-App Notification Center** | `mobile-app/components/notifications/reanimated-notifications-center.tsx` | Matches iOS 26+ Liquid Glass design (`Notifications | Insights`, `HIGH-PRIORITY` / `THIS WEEK`), attached image rendering, mark read & mark all read | Add search input, extended category filters (`Announcements`, `Maintenance`, `HR`, `Wishes`, `Emergency`), detail sheet with Acknowledge/Dismiss/Delete actions, pagination. |
| **Popup Sheet & Listener** | `mobile-app/app/sheets/broadcast-popup.tsx`, `mobile-app/components/notifications/platform-broadcast-listener.tsx`, `mobile-app/store/broadcast-popup-store.ts` | Native iOS 26+ `formSheet`, currently local SecureStore dismissal only | Upgrade to server-backed `/api/v1/platform/notifications/popups/active`, sequential popup queue (priority-sorted), server-side `acknowledge` & `dismiss` mutations, and frequency compliance. |

---

## 3. Identified Infrastructure Gaps & Risks

1. **Flat JSON Broadcast Storage (`settings` table):** Cannot scale to per-recipient delivery state, read/acknowledge/dismiss timestamps, channel retry counts, dead-letter tracking, or filterable delivery analytics.
2. **Synchronous Inline Fan-Out:** Previous `dispatchBroadcastToAudience` looped over users inside a single request/background task without durable chunking, retry backoff, or idempotency constraints.
3. **Client-Only Popup Dismissal (`localStorage` / `SecureStore`):** Clearing browser cache or switching devices re-shows already-acknowledged popups; Super Admin has zero visibility into acknowledgement completion.
4. **Incomplete Audience Targeting:** No server-resolved targeting for RBAC `WorkspaceRole`s, `Department`s, `Branch`es, or individual user search with pre-publish recipient preview.
5. **Missing Maintenance Lifecycle Separation:** No structured maintenance announcement entity tracking `Draft -> Scheduled -> Notification Sent -> Maintenance Active -> Maintenance Completed -> Cancelled`, affected apps/modules/tenants, or pre/during/post user banners.
6. **Missing Tenant-Scoped Wishes & Safe Templates Engine:** No opt-in tenant preference check for employee birthdays/anniversaries and no XSS-safe `{{placeholder}}` global template engine.
7. **iOS Rich Push Image Caveat:** FCM HTTP v1 sets `aps["mutable-content"] = 1` + `fcm_options.image`, and Expo sets `richContent.image` + `mutableContent: true`, which displays rich images on Android natively; on iOS, OS lock-screen thumbnails require an Xcode Notification Service Extension (`NSE`) in native EAS/Xcode builds. When NSE is absent, the notification still delivers cleanly and renders the full image inside the in-app detail/popup view.
8. **Security Risks Mitigated by New Architecture:**
   - All audience resolution is 100% server-authoritative using authenticated `User`, `UserRole`, `UserRoleAssignment`, `Employee`, and `Tenant` relationships.
   - Push payloads carry compact versioned identifiers (`notificationId`, `campaignId`, `title`, `body`, `imageUrl`, `priority`, `actionUrl`, `tenantId`, `payloadVersion`) with **zero** confidential employee/payroll/PII fields.
   - Cross-tenant recipient queries are strictly guarded by `req.user.tenantId` and `req.user.userId`; Super Admin routes strictly enforce `requireAuth + requireSuperAdmin + superAuditMiddleware`.
   - Template rendering escapes HTML entities and strips script tags / `javascript:` URLs before persistence and rendering.

---

## 4. Implementation Dependency Order

1. **Database Schema & Migration (`Phase B`)** → Prisma models `GlobalNotification`, `GlobalNotificationAudience`, `GlobalNotificationRecipient`, `GlobalNotificationDelivery`, `GlobalNotificationTemplate`, `TenantWishesSetting` pushed cleanly to PostgreSQL and Prisma Client regenerated.
2. **Backend Modular Engine (`Phase B/D/E/H/I/J/K/L`)** → `audience-resolver`, `template-renderer`, `global-notification-queue`, `global-notification` services + `/api/v1/super/notifications/*`, `/api/v1/platform/notifications/*`, backward-compatible `/api/super/broadcasts/*` + `ManagedSchedulerService` jobs.
3. **Super Admin Enterprise Dashboard (`Phase C/D/E/I/J/K`)** → Modular `/super/notifications` UI with 12 KPI widgets, 10 sections, and 5-step creation wizard.
4. **Web CMS & Mobile App Integration (`Phase F/G/H/L`)** → Server-backed popup queues, upgraded Web & Mobile notification centers, token refresh + deep-link tap resolution, and realtime listeners.
5. **Automated Security/Functional Verification & Documentation Suite (`Phase M/N`)**.
