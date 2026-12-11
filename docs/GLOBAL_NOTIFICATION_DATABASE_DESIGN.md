# MasterHRMS — Global Notification Database Design

**Schema File:** `server/prisma/schema.prisma`  
**Forward Migration:** `server/prisma/migrations/20261211000000_global_notification_center/migration.sql`

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    GlobalNotification ||--o{ GlobalNotificationAudience : targets
    GlobalNotification ||--o{ GlobalNotificationRecipient : reaches
    GlobalNotification ||--o{ GlobalNotificationDelivery : tracks
    GlobalNotificationRecipient ||--o{ GlobalNotificationDelivery : per_channel
```

## 2. Relational Tables & Indexing Strategy

### `global_notifications` (`GlobalNotification`)
- **Purpose:** Master campaign record for all global/tenant broadcasts, popups, maintenance advisories, and wishes.
- **Key Columns:** `id`, `title`, `short_description`, `message`, `category`, `custom_category`, `priority`, `icon`, `image_url`, `attachment_metadata` (JSONB), `action_label`, `action_url`, `audience_type`, `audience_config_json`, `channels_json`, `display_config_json`, `maintenance_json`, `status`, `scheduled_at` (UTC), `published_at` (UTC), `expires_at` (UTC), `cancelled_at` (UTC), aggregate counters (`target_tenant_count`, `target_user_count`, `delivered_count`, `failed_count`, `pending_count`, `read_count`, `acknowledged_count`), `created_by`, `tenant_scope_id`.
- **Indexes:** `(status, scheduled_at)` for fast 60-second scheduler sweeps, `(status, expires_at)` for expiry sweeps, `(category, status)`, `(priority, status)`, `(tenant_scope_id, status)`, `(created_at)`.

### `global_notification_audiences` (`GlobalNotificationAudience`)
- **Purpose:** Normalized audience targeting rules linked via cascade FK `notification_id → global_notifications(id)`.
- **Indexes:** `(notification_id, target_type)`, `(tenant_scope)`.

### `global_notification_recipients` (`GlobalNotificationRecipient`)
- **Purpose:** Server-backed per-user state (read, acknowledged, dismissed, personal delete, popup shown count/timestamp) and optional link to `notifications.id` (`in_app_notification_id`).
- **Unique Constraint:** `UNIQUE (notification_id, user_id, tenant_id)` — guarantees idempotent recipient fan-out across retries and multi-tenant memberships.
- **Indexes:** `(user_id, tenant_id, read_at)`, `(user_id, tenant_id, dismissed_at)`, `(user_id, tenant_id, acknowledged_at)`, `(notification_id, delivery_status)`, `(tenant_id, created_at)`.

### `global_notification_deliveries` (`GlobalNotificationDelivery`)
- **Purpose:** Independent per-channel delivery telemetry (`in_app`, `in_app_popup`, `mobile_push`, `web_push`, `email`), provider metadata (`internal`, `fcm`, `expo`, `vapid`, `smtp`), device platform, attempt counters, exponential backoff `next_retry_at`, and `failure_reason`.
- **Unique Constraint:** `UNIQUE (idempotency_key)` where `idempotency_key = sha256(notificationId:recipientId:channel)` — prevents duplicate pushes on retries.
- **Indexes:** `(status, next_retry_at)` for retry worker sweeps, `(notification_id, channel, status)`, `(recipient_id, channel)`, `(tenant_id, created_at)`.

### `global_notification_templates` (`GlobalNotificationTemplate`)
- **Purpose:** Multilingual-ready (`language` column) reusable templates with default priority, channels, popup behavior, image, and CTA.
- **Indexes:** `(category, status)`, `(language, status)`.

### `tenant_wishes_settings` (`TenantWishesSetting`)
- **Purpose:** Per-tenant opt-in configuration (`UNIQUE (tenant_id)`, `enabled DEFAULT false`) controlling Birthday, Work Anniversary, Festival, and Company Anniversary greetings strictly inside each tenant's scope.

## 3. Existing Models Reused (Unmodified)
- `Notification` (`notifications`): Continues to back the unified user inbox (`/me/notifications`, `/hr/notifications`, Mobile `ReanimatedNotificationsCenter`).
- `Setting` (`scope='USER', group='native_push'` / `group='web_push'`): Continues to store registered mobile push tokens (`NativePushStore`) and Web Push subscriptions (`PushSubscriptionStore`).
- `OutboxEvent`: Continues to store durable email jobs via `EmailOutboxService`.
- `ScheduledJobRun`: Continues to log execution history for `ManagedSchedulerService`.
