import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { isHrAdminActor, isWorkspaceAdminActor } from "../middleware/domain-rbac.middleware";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { resolveTenantId } from "../lib/tenant";
import { VapidService } from "../services/vapid.service";
import { PushSubscriptionStore } from "../services/push-subscription.store";
import { NativePushStore } from "../services/native-push.store";
import { NativePushDispatcher } from "../services/native-push-dispatcher.service";
import { SsrfGuardError, SsrfGuardService } from "../services/security/ssrf-guard.service";

export const pushRouter = Router();
pushRouter.use(requireAuth);

// GET /api/notifications/push/status - Get VAPID key and combined Web/Mobile push status
// Placed before resolveTenantContext so platform Super Admins (no tenantId) get a clean 200 status.
pushRouter.get("/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const keys = VapidService.getVapidKeys();
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId;

    if (!tenantId) {
      return res.json({
        success: true,
        data: {
          vapidPublicKey: null,
          hasActiveSubscription: false,
          webPushCount: 0,
          nativeDeviceCount: 0,
          totalActiveCount: 0,
          tenantScoped: false,
          serviceWorker: { path: "/sw.js", scope: "/" },
        },
      });
    }

    const [activeSubs, activeDevices] = await Promise.all([
      PushSubscriptionStore.getActiveSubscriptions(tenantId, userId),
      NativePushStore.getActiveDeviceTokens(tenantId, userId),
    ]);

    return res.json({
      success: true,
      data: {
        vapidPublicKey: keys.publicKey,
        hasActiveSubscription: activeSubs.length > 0 || activeDevices.length > 0,
        webPushCount: activeSubs.length,
        nativeDeviceCount: activeDevices.length,
        totalActiveCount: activeSubs.length + activeDevices.length,
        serviceWorker: { path: "/sw.js", scope: "/" },
      },
    });
  } catch (error: any) {
    console.error("[PushRoutes] Status check error:", error);
    return res.status(500).json({ success: false, error: error.message || "Failed to check push status" });
  }
});

// Enforce strict tenant isolation on all push registration, revocation, diagnostics, and test endpoints
pushRouter.use(resolveTenantContext);

// ── NATIVE MOBILE DEVICE TOKEN REGISTRATION (FCM / EXPO / APNS) ─────────────

// POST /api/notifications/push/device-token - Register a native mobile device token
const handleRegisterDeviceToken = async (req: AuthRequest, res: Response) => {
  try {
    const { token, platform, tokenType, deviceId, appVersion } = req.body || {};
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;

    if (!token || typeof token !== "string" || token.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: "Missing required 'token' string field in request body.",
      });
    }

    const userAgent = (req.headers["user-agent"] as string) || "MasterHRMS Mobile";

    const stored = await NativePushStore.saveDeviceToken({
      tenantId,
      userId,
      token: token.trim(),
      platform,
      tokenType,
      deviceId,
      appVersion,
      userAgent,
    });

    console.log(
      `[PushRoutes] Successfully registered native device token for user ${userId} on device ${stored.deviceId} (${stored.platform}/${stored.tokenType}) in tenant ${tenantId}`
    );

    return res.status(201).json({
      success: true,
      message: "Native device push token registered successfully",
      data: {
        id: stored.id,
        deviceId: stored.deviceId,
        platform: stored.platform,
        tokenType: stored.tokenType,
        createdAt: stored.createdAt,
      },
    });
  } catch (error: any) {
    console.error("[PushRoutes] Device token registration error:", error);
    return res.status(500).json({ success: false, error: error.message || "Failed to register device token" });
  }
};

pushRouter.post("/device-token", requireAuth, handleRegisterDeviceToken);
pushRouter.post("/register-device", requireAuth, handleRegisterDeviceToken);

// DELETE & POST /api/notifications/push/device-token - Revoke native device token
const handleRevokeDeviceToken = async (req: AuthRequest, res: Response) => {
  try {
    const { token, deviceId } = req.body || {};
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;

    if (!token && !deviceId) {
      return res.status(400).json({
        success: false,
        error: "Missing required 'token' or 'deviceId' in request body.",
      });
    }

    const revoked = await NativePushStore.revokeDeviceToken(
      tenantId,
      userId,
      token || deviceId
    );

    return res.json({
      success: true,
      revoked,
      message: "Native device push token revoked successfully",
    });
  } catch (error: any) {
    console.error("[PushRoutes] Revoke device token error:", error);
    return res.status(500).json({ success: false, error: error.message || "Failed to revoke device token" });
  }
};

pushRouter.delete("/device-token", requireAuth, handleRevokeDeviceToken);
pushRouter.post("/device-token/revoke", requireAuth, handleRevokeDeviceToken);

// GET /api/notifications/push/device-tokens - List registered native devices
pushRouter.get("/device-tokens", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;

    const activeDevices = await NativePushStore.getActiveDeviceTokens(tenantId, userId);

    return res.json({
      success: true,
      data: activeDevices.map((d) => ({
        id: d.id,
        deviceId: d.deviceId,
        platform: d.platform,
        tokenType: d.tokenType,
        appVersion: d.appVersion,
        createdAt: d.createdAt,
        lastSeenAt: d.lastSeenAt,
        status: d.status,
      })),
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to fetch device tokens" });
  }
});

// ── BROWSER WEB PUSH SUBSCRIPTIONS (VAPID) ──────────────────────────────────

// POST /api/notifications/push/subscribe - Register a Web Push subscription with device-level association
pushRouter.post("/subscribe", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { endpoint, keys, deviceId, platform, sessionTokenId } = req.body || {};
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = resolveTenantId(req, res);
    if (!tenantId) return;

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({
        success: false,
        error: "Missing required push subscription fields: endpoint, keys.p256dh, and keys.auth must all be provided.",
      });
    }

    const safeEndpoint = await SsrfGuardService.assertSafeOutboundUrl(String(endpoint).trim(), {
      allowHttpInDev: false,
    });

    const userAgent = req.headers["user-agent"] || "Web Browser";

    const stored = await PushSubscriptionStore.saveSubscription({
      tenantId,
      userId,
      subscription: { endpoint: safeEndpoint.url, keys },
      userAgent,
      deviceId,
      platform,
      sessionTokenId,
    });

    console.log(`[PushRoutes] Successfully registered push subscription for user ${userId} on device ${stored.deviceId} in tenant ${tenantId}`);

    return res.status(201).json({
      success: true,
      message: "Push subscription registered successfully",
      data: {
        subscriptionId: stored.id,
        deviceId: stored.deviceId,
        createdAt: stored.createdAt,
      },
    });
  } catch (error: any) {
    if (error instanceof SsrfGuardError) {
      return res.status(400).json({ success: false, code: error.code, error: error.message });
    }
    console.error("[PushRoutes] Subscription registration error:", error);
    return res.status(500).json({ success: false, error: error.message || "Failed to register push subscription" });
  }
});

// POST & DELETE /api/notifications/push/unsubscribe - Device-specific de-registration
const handleUnsubscribe = async (req: AuthRequest, res: Response) => {
  try {
    const { endpoint, deviceId } = req.body || {};
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;

    if (!endpoint && !deviceId) {
      return res.status(400).json({ success: false, error: "Missing required endpoint or deviceId in request body" });
    }

    const revoked = await PushSubscriptionStore.revokeDeviceSubscription(tenantId, userId, deviceId || endpoint);

    return res.json({
      success: true,
      revoked,
      message: "Device push subscription revoked successfully",
    });
  } catch (error: any) {
    console.error("[PushRoutes] Unsubscribe error:", error);
    return res.status(500).json({ success: false, error: error.message || "Failed to remove push subscription" });
  }
};

pushRouter.delete("/unsubscribe", requireAuth, handleUnsubscribe);
pushRouter.post("/unsubscribe", requireAuth, handleUnsubscribe);

// ── DIAGNOSTICS & TESTING ───────────────────────────────────────────────────

// GET /api/notifications/push/diagnostics - Secure, sanitized diagnostic status
pushRouter.get("/diagnostics", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const keys = VapidService.getVapidKeys();
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;

    const [activeSubs, activeDevices] = await Promise.all([
      PushSubscriptionStore.getActiveSubscriptions(tenantId, userId),
      NativePushStore.getActiveDeviceTokens(tenantId, userId),
    ]);

    return res.json({
      success: true,
      data: {
        provider: "HYBRID_WEB_AND_NATIVE_FCM",
        vapidConfigured: Boolean(keys.publicKey && keys.privateKey),
        vapidSubject: keys.subject,
        vapidPublicKey: keys.publicKey,
        hasActiveSubscription: activeSubs.length > 0 || activeDevices.length > 0,
        webPushCount: activeSubs.length,
        nativeDeviceCount: activeDevices.length,
        serviceWorker: { path: "/sw.js", scope: "/" },
        webSubscriptions: activeSubs.map((s) => ({
          id: s.id,
          deviceId: s.deviceId,
          platform: s.platform,
          userAgent: s.userAgent,
          createdAt: s.createdAt,
          lastSeenAt: s.lastSeenAt,
          status: s.status,
        })),
        nativeDevices: activeDevices.map((d) => ({
          id: d.id,
          deviceId: d.deviceId,
          platform: d.platform,
          tokenType: d.tokenType,
          appVersion: d.appVersion,
          createdAt: d.createdAt,
          lastSeenAt: d.lastSeenAt,
          status: d.status,
        })),
      },
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to load push diagnostics" });
  }
});

// POST /api/notifications/push/test - Dispatch test push to verify web and/or native delivery
pushRouter.post("/test", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId || (req.user as any).id;
    const tenantId = req.user!.tenantId!;
    const target = req.body?.target || "all"; // 'all' | 'web' | 'mobile'

    const [activeSubs, activeDevices] = await Promise.all([
      PushSubscriptionStore.getActiveSubscriptions(tenantId, userId),
      NativePushStore.getActiveDeviceTokens(tenantId, userId),
    ]);

    if (activeSubs.length === 0 && activeDevices.length === 0) {
      return res.status(400).json({
        success: false,
        error: "No active push subscriptions or mobile device tokens found for current user. Please register a device first.",
      });
    }

    const isHrOrAdmin = isHrAdminActor(req) || isWorkspaceAdminActor(req);
    const isSuper = (req.user?.roles || []).some((r) => String(r).toLowerCase() === "super_admin");
    const defaultUrl = isHrOrAdmin ? "/hr/notifications" : "/me/notifications";

    const rawUrlCandidate = req.body?.actionUrl ?? req.body?.url ?? req.body?.linkTo;
    let customUrl = defaultUrl;
    if (typeof rawUrlCandidate === "string" && rawUrlCandidate.trim().length > 0) {
      const trimmed = rawUrlCandidate.trim();
      const isSafeRelative =
        trimmed.startsWith("/") &&
        !trimmed.startsWith("//") &&
        !/[\r\n\0]/.test(trimmed) &&
        !/^\/\\/.test(trimmed);
      if (isSafeRelative) {
        const lower = trimmed.toLowerCase();
        if (lower.startsWith("/super") && !isSuper) {
          customUrl = defaultUrl;
        } else if (lower.startsWith("/hr") && !isHrOrAdmin) {
          customUrl = "/me/notifications";
        } else {
          customUrl = trimmed;
        }
      }
    }

    const customTitle = req.body?.title || "MasterHRMS Platform Notification";
    const customBody = req.body?.body || req.body?.message || "This is a verified test push notification from MasterHRMS.";

    const testPayload = {
      type: "NOTIFICATION_NEW",
      eventType: "NOTIFICATION_NEW",
      schemaVersion: "1.0",
      id: `test_notif_${Date.now()}`,
      notificationId: `test_notif_${Date.now()}`,
      tenantId,
      title: customTitle,
      body: customBody,
      message: customBody,
      module: req.body?.module || "SYSTEM",
      linkTo: customUrl,
      actionUrl: customUrl,
      icon: "/assets/img/logo-small.svg",
      badge: "/assets/img/favicon.png",
      tag: `notif_test_${Date.now()}`,
      timestamp: new Date().toISOString(),
    };

    let webSuccessful = 0;
    let mobileSuccessful = 0;

    // 1. Web Push dispatch
    if ((target === "all" || target === "web") && activeSubs.length > 0) {
      const results = await Promise.all(
        activeSubs.map((sub) =>
          VapidService.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            testPayload,
            { ttl: 86400, urgency: "normal", topic: "test_notification" }
          )
        )
      );
      webSuccessful = results.filter((r) => r.success).length;
    }

    // 2. Native Mobile Push dispatch
    if ((target === "all" || target === "mobile") && activeDevices.length > 0) {
      const nativeRes = await NativePushDispatcher.dispatch(activeDevices, testPayload);
      mobileSuccessful = nativeRes.sent;
    }

    return res.json({
      success: true,
      message: `Test push dispatched. Web: ${webSuccessful}/${activeSubs.length}, Mobile: ${mobileSuccessful}/${activeDevices.length}`,
      data: {
        web: { total: activeSubs.length, successful: webSuccessful },
        mobile: { total: activeDevices.length, successful: mobileSuccessful },
      },
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, error: error.message || "Failed to dispatch test push" });
  }
});
