# MasterHRMS — Global Notification Deployment & Operations Guide

## 1. Database Migration (Zero-Downtime Forward SQL)

Apply the idempotent forward migration before starting the updated backend:

```bash
cd server
npx prisma db execute \
  --file prisma/migrations/20261211000000_global_notification_center/migration.sql \
  --schema prisma/schema.prisma
npx prisma generate
```

This creates 6 additive tables (`global_notifications`, `global_notification_audiences`, `global_notification_recipients`, `global_notification_deliveries`, `global_notification_templates`, `tenant_wishes_settings`) without altering or locking any existing tables.

## 2. Environment Variables & Channel Readiness

Verify live readiness anytime at `GET /api/v1/super/notifications/settings/channel-health` or in `/super/notifications → Settings`:

| Channel | Required Env Variables | Current Local Runtime Finding |
| --- | --- | --- |
| **In-App & Popup** | `DATABASE_URL` | Operational |
| **Mobile Push (FCM HTTP v1)** | Valid JSON in `FIREBASE_SERVICE_ACCOUNT` or `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`) | Currently parsed as `fcmConfigured: false` in local `.env` — replace placeholder/malformed value with actual Firebase Admin SDK Service Account JSON for direct FCM delivery. |
| **Mobile Push (Expo)** | EAS `projectId` in `mobile-app/app.json` | Enabled for Expo Push Tokens |
| **Web Push (VAPID)** | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (auto-managed by `VapidService`) | Operational |
| **Email Outbox** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL` | Operational when configured; channel automatically locked off if missing |
| **Realtime** | Socket.IO server + optional `PUSHER_ENABLED=true`, `PUSHER_SECRET`, `PUSHER_CLUSTER` | Operational (falls back cleanly to polling on serverless) |
| **Public Media Origin** | `PUBLIC_APP_URL` (e.g., `https://www.masterhrms.com`) | Required so Android/iOS OS push fetchers can download `/uploads/platform/broadcasts/*` images |

## 3. Managed Background Jobs

Automatically registered in `ManagedSchedulerService` on server boot (`server/src/index.ts`):
- `global_notifications.schedule_and_expiry` — Runs every **1 minute**: publishes due scheduled campaigns, expires elapsed campaigns, and syncs Maintenance Announcement lifecycle states.
- `global_notifications.retry_deliveries` — Runs every **2 minutes**: retries `retrying` deliveries whose exponential backoff (`60s → 180s → 600s → 1800s`) has elapsed; transitions exhausted rows to `dead_letter`.
- `global_notifications.automated_wishes` — Runs **daily at 09:00 UTC**: processes Birthday & Work Anniversary wishes strictly for tenants with `tenant_wishes_settings.enabled = true`.

## 4. Rollback & Safety Notes

- Maintenance Announcements are strictly decoupled from `system.maintenance_mode` HTTP 503 lockout; cancelling or deleting a Maintenance Announcement never disrupts workspace availability.
- If a scheduled global broadcast must be halted before delivery, click **Cancel** in `/super/notifications` (`POST /api/v1/super/notifications/:id/cancel`).
- Keep local testing isolated until ready for production release (`git push` / Vercel deployment / signed APK build are intentionally not triggered automatically).
