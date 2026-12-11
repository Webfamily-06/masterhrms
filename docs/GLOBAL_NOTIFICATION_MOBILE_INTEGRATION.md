# MasterHRMS — Mobile Push & In-App Notification Integration Guide

## 1. Device Push Registration Lifecycle (`mobile-app/services/push-notifications.ts`)

1. **Permission & Channel Setup:** After authenticated bootstrap, `registerDevicePushToken({ requestPermissions })` initializes Android channels (`default`, `incoming_calls`, `announcements`, `maintenance`, `emergency`) via `ensureAndroidNotificationChannels()` (`mobile-app/services/permissions.ts`) and requests OS notification permissions.
2. **Token Acquisition:** Acquires Expo Push Token (preferred when EAS `projectId` is configured) or native FCM/APNs device token via `expo-notifications`, skipping cleanly on Web and Android Expo Go.
3. **Server Registration:** Calls `POST /api/notifications/push/device-token` with `{ token, platform, tokenType, deviceId, appVersion }`. Backend binds the token strictly to `(req.user.userId, req.user.tenantId)` from the authenticated session — never trusting a client-supplied tenant ID.
4. **Automatic Token Rotation:** `Notifications.addPushTokenListener` re-registers refreshed FCM/APNs tokens automatically.
5. **Logout Deactivation:** Sign-out calls `revokeDevicePushToken()` (`DELETE /api/notifications/push/device-token`) and clears `REGISTERED_PUSH_TOKEN_KEY` from SecureStore.

## 2. Compact Versioned Push Payload (`payloadVersion: "2.0"`)

```json
{
  "payloadVersion": "2.0",
  "notificationId": "uuid",
  "globalNotificationId": "uuid",
  "recipientId": "uuid",
  "notificationType": "maintenance",
  "priority": "high",
  "tenantContext": "tenant-uuid",
  "title": "Scheduled Maintenance",
  "body": "Brief summary (<=220 chars)",
  "imageUrl": "https://www.masterhrms.com/uploads/platform/broadcasts/gn-xxx.png",
  "actionUrl": "/me/notifications"
}
```

- **Zero Confidential PII:** Payroll amounts, employee DOBs, passwords, tokens, and private HR records are NEVER placed inside push payloads.
- **Authenticated Fetch on Tap:** Tapping a notification (foreground, background, or cold launch via `getLastNotificationResponseAsync`) resolves `GET /api/v1/platform/notifications/:id`, validating user authentication, tenant ownership, and expiry before marking read and opening `/sheets/broadcast-popup` or safe internal route (`/super/*` routes are blocked from mobile employee routing).

## 3. Android & iOS Rich Image Rendering

- **Android:** Supported natively through FCM HTTP v1 (`notification.image` + `android.notification.image`) and Expo Push (`richContent.image`) across the `announcements`, `maintenance`, and `emergency` channels. `google-services.json` is configured in `mobile-app/app.json`.
- **iOS:** Payload sets `aps["mutable-content"] = 1` + `fcm_options.image` (FCM) and `mutableContent: true` + `richContent.image` (Expo). `GoogleService-Info.plist` and `UIBackgroundModes: ["audio", "voip", "remote-notification"]` are configured in `mobile-app/app.json`. Note: OS lock-screen rich image thumbnails on iOS require adding a native Xcode **Notification Service Extension (NSE)** target during macOS/EAS IPA builds; when NSE is absent, iOS delivers the standard alert push cleanly and displays the full high-res banner image immediately inside `/sheets/broadcast-popup`.

## 4. Native iOS 26+ Popup Sheet & Notification Center

- `PlatformBroadcastListener` polls `/api/v1/platform/notifications/popups/active` with `x-session-started-at`, enqueues popups sequentially by priority via `useBroadcastPopupStore`, and presents `app/sheets/broadcast-popup.tsx` (`presentation: 'formSheet'`).
- `ReanimatedNotificationsCenter` (`mobile-app/components/notifications/reanimated-notifications-center.tsx`) provides the `Notifications | Insights` segmented view, `HIGH-PRIORITY` / `THIS WEEK` cards, category pills, attached images, and `<EmptyState />` animated SVG (`appearance="filled"`, `accent="primary"`, `backdrop="floor"`).
