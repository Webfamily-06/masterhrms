# MasterHRMS — Global Notification & Communication System Architecture

## 1. High-Level System Architecture

```mermaid
flowchart TD
    SA["Super Admin (/super/notifications)"] --> API["Express API (/api/v1/super/notifications/*)"]
    API --> AUTH["requireAuth + requireSuperAdmin + superAuditMiddleware"]
    AUTH --> SVC["GlobalNotificationService"]
    SVC --> AR["AudienceResolverService (Server-Authoritative RBAC/Tenant/Dept/User)"]
    SVC --> TPL["TemplateRendererService (XSS-Safe Whitelisted Placeholders)"]
    SVC --> DB[("PostgreSQL (global_notifications + recipients + deliveries)")]
    SVC --> Q["GlobalNotificationQueueService (Async Chunked Fan-Out)"]
    MS["ManagedSchedulerService (60s Schedule/Expiry, 2m Retry, Daily Opt-In Wishes)"] --> Q

    Q --> INAPP["In-App Inbox (notifications table + Socket.IO + Pusher)"]
    Q --> POPUP["Server-Backed Popup Queue (popup:new + frequency rules)"]
    Q --> MPUSH["Mobile Push (NativePushDispatcher: FCM HTTP v1 + Expo)"]
    Q --> WPUSH["Web Push (VapidService RFC 8291/8292 + sw.js)"]
    Q --> EMAIL["Email Outbox (EmailOutboxService when SMTP verified)"]

    INAPP --> WEB["Web CMS (/me/notifications, /hr/notifications, Drawer, Banner)"]
    POPUP --> WEB
    INAPP --> MOB["Mobile App (ReanimatedNotificationsCenter + formSheet Popup)"]
    POPUP --> MOB
    MPUSH --> MOB
```

## 2. Core Architectural Principles

1. **Asynchronous Non-Blocking Dispatch:** Publishing a notification transitions the campaign to `queued` and returns `HTTP 202 Accepted` immediately. Fan-out runs asynchronously in chunks (`CHUNK_SIZE = 25`) via `setImmediate` + `trackBackgroundTask`, preventing HTTP request timeouts during large broadcasts.
2. **Server-Authoritative Audience Resolution:** Clients submit structured audience criteria (`mode`, `tenantIds`, `planIds`, `roleNames`, `workspaceRoleIds`, `departmentIds`, `branchIds`, `userIds`). The server resolves actual recipients exclusively through verified `Tenant`, `UserRole`, `UserRoleAssignment`, `Employee`, `Department`, and `Branch` relationships, automatically excluding `super_admin` accounts.
3. **Strict Multi-Tenant Isolation:**
   - Global Super Admin orchestration uses `rawPrisma` guarded by `requireAuth + requireSuperAdmin`.
   - Every recipient endpoint (`/api/v1/platform/notifications/*`) binds queries strictly to `(req.user.userId, req.user.tenantId)`.
   - Automated personal Wishes (Birthdays, Work Anniversaries) are disabled by default (`TenantWishesSetting.enabled = false`) and run strictly inside each opted-in tenant's boundary.
4. **Honest Delivery State Machine (Zero Fake Receipts):**
   - `in_app` / `in_app_popup` → `delivered` once persisted and emitted.
   - `mobile_push` / `web_push` / `email` → `accepted` when the upstream push/SMTP provider accepts the request (explicitly distinct from confirmed OS device receipt), `skipped` when the user has no active device/subscription, `retrying` with exponential backoff (`60s → 180s → 600s → 1800s`), or `dead_letter` after 4 attempts.
5. **Maintenance Announcement vs Maintenance Lockout Separation:**
   - Maintenance Announcements (`category = "maintenance"`) manage a 6-stage communication lifecycle (`draft → scheduled → notification_sent → maintenance_active → maintenance_completed / cancelled`) and never mutate `system.maintenance_mode` HTTP 503 lockout middleware (`server/src/middleware/maintenance.ts`).
6. **Dual Realtime + Persistent Storage:**
   - Socket.IO (`notification:new`, `popup:new`, `maintenance:updated`, `notification:ack`) and Pusher act as real-time accelerators on top of durable PostgreSQL tables so all notifications, popups, and acknowledgements survive restarts, offline intervals, and device switches.
