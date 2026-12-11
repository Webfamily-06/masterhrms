# MasterHRMS — Global Notification API Documentation

All timestamps are ISO-8601 UTC. All Super Admin endpoints require `Authorization: Bearer <token>` with verified `DeviceSession` and `super_admin` role (`requireAuth + requireSuperAdmin + superAuditMiddleware`).

## 1. Super Admin Endpoints (`/api/v1/super/notifications`)

| Method | Endpoint | Purpose | Status Codes |
| --- | --- | --- | --- |
| `GET` | `/overview` | 12 KPI widgets, live channel health diagnostics, and 8 recent campaigns | `200`, `401`, `403` |
| `GET` | `/targeting-catalog` | Live tenants, subscription plans, RBAC `AppRole` + `WorkspaceRole`s, departments, branches | `200`, `401`, `403` |
| `GET` | `/search-users?q=&tenantId=&role=&limit=` | Search individual non-super-admin users across tenants | `200`, `401`, `403` |
| `POST` | `/preview-recipients` | Server-resolved recipient preview (`tenantCount`, `userCount`, `roleBreakdown`, `tenantBreakdown`, `sampleRecipients`) | `200`, `400`, `401`, `403` |
| `POST` | `/upload-image` | Multipart `image` upload (JPG/JPEG/PNG/WebP, 6 MB max, magic-byte checked) → `/uploads/platform/broadcasts/...` | `201`, `400`, `401`, `403` |
| `POST` | `/upload-attachment` | Multipart `file` upload (PDF/Image, 8 MB max) | `201`, `400`, `401`, `403` |
| `GET` | `/` | Paginated list with `status`, `category`, `priority`, `search`, `popupOnly`, `maintenanceOnly`, `wishesOnly` | `200`, `401`, `403` |
| `POST` | `/` | Create draft (`201`), scheduled (`201`), or immediate queued (`202 Accepted`) campaign | `201`, `202`, `400`, `429` |
| `GET` | `/:id` | Full campaign details + channel delivery breakdown | `200`, `404` |
| `PATCH` | `/:id` | Update notification fields & audience rules | `200`, `400`, `404` |
| `POST` | `/:id/publish` | Enqueue immediate asynchronous fan-out | `202`, `400`, `404`, `429` |
| `POST` | `/:id/schedule` | Schedule or reschedule `scheduledAt` / `expiresAt` (UTC) | `200`, `400`, `404` |
| `POST` | `/:id/cancel` | Cancel scheduled/active campaign & emit maintenance cancel update | `200`, `404` |
| `PATCH` | `/:id/maintenance-lifecycle` | Advance maintenance lifecycle (`draft → scheduled → notification_sent → maintenance_active → maintenance_completed / cancelled`) with optional `sendCompletionNotification` | `200`, `400`, `404` |
| `DELETE` | `/:id` | Delete campaign and cascaded records | `200`, `404` |
| `GET` | `/reports/deliveries` | Summary metrics + paginated filterable per-recipient channel logs | `200` |
| `GET` | `/reports/deliveries/export` | Formula-injection-safe CSV export of delivery report | `200` (`text/csv`) |
| `POST` | `/reports/retry` | Re-queue failed/dead-letter deliveries by `notificationId` or `deliveryId` | `200` |
| `GET` / `POST` / `PATCH /:id` / `DELETE /:id` | `/templates` | Safe reusable template CRUD (lazily seeds 5 system templates) | `200`, `201`, `400` |
| `GET` / `PUT` | `/wishes/settings` | Per-tenant opt-in wishes configuration | `200`, `400` |
| `POST` | `/wishes/run` | Trigger opt-in wishes engine (`{ dryRun?: boolean, tenantId?: string }`) | `200` |
| `GET` | `/settings/channel-health` | Live FCM / Expo / VAPID / SMTP / Socket.IO / Pusher verification | `200` |

## 2. Authenticated Recipient Endpoints (`/api/v1/platform/notifications`)

Strictly scoped to `(req.user.userId, req.user.tenantId)`:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/popups/active?sessionStartedAt=` | Returns priority-ordered active `popups` (honoring frequency, expiry, dismissal, ack) and `banners` |
| `GET` | `/inbox?filter=&search=&page=&limit=` | Unified paginated inbox (`all`, `unread`, `announcements`, `maintenance`, `hr`, `wishes`, `emergency`) |
| `GET` | `/:id` | Authenticated notification detail lookup (returns `404` for cross-tenant IDs; flags `isExpired`) |
| `POST` | `/:id/read` | Marks notification read on both `GlobalNotificationRecipient` and `Notification` |
| `POST` | `/:id/acknowledge` | Persists `acknowledgedAt` server-side, updates campaign counters, emits `notification:ack` |
| `POST` | `/:id/dismiss` | Persists `dismissedAt` server-side (returns `400` if `requireAcknowledgement && !allowDismiss`) |
| `POST` | `/:id/popup-shown` | Increments `popupShownCount` & `lastPopupShownAt` for custom/once-per-user frequency |
| `DELETE` | `/:id` | Soft-deletes from recipient's personal view without affecting other users or audit logs |

## 3. Device Push Endpoints (`/api/notifications/push`)

- `GET /status` — VAPID public key + registered web & native device counts
- `POST /device-token` — Register/refresh Expo, FCM, or APNs token bound to authenticated `(userId, tenantId)`
- `DELETE /device-token` — Revoke current device token on logout
- `GET /device-tokens` — List active devices for authenticated user in current tenant
- `POST /subscribe` / `DELETE /unsubscribe` — Web Push VAPID browser subscription lifecycle
