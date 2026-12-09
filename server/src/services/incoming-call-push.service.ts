import { trackBackgroundTask } from "../lib/background-tasks";
import { VapidService } from "./vapid.service";
import { PushSubscriptionStore } from "./push-subscription.store";
import { NativePushStore } from "./native-push.store";
import { NativePushDispatcher } from "./native-push-dispatcher.service";

export interface IncomingCallPushPayload {
  eventType: "CALL_INCOMING" | "CALL_CANCELLED" | "CALL_TIMEOUT";
  schemaVersion: "1.0";
  callId: string;
  tenantId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string | null;
  callType: "audio" | "video";
  threadId?: string;
  issuedAt: string;
  expiresAt: string;
  actionRoute: string;
}

export class IncomingCallPushService {
  /**
   * Dispatches high-urgency Web Push (VAPID) and Native Mobile Push (FCM HTTP v1 / Expo)
   * notifications to all active devices of the recipient for an incoming call.
   */
  public static async sendIncomingCallPush(session: {
    callId: string;
    tenantId: string;
    callerId: string;
    callerName: string;
    callerAvatar?: string | null;
    targetUserId: string;
    callType: "audio" | "video";
    threadId?: string;
  }): Promise<{ attempts: number; successful: number; failed: number; sentCount?: number; failureCount?: number }> {
    const { callId, tenantId, callerId, callerName, callerAvatar, targetUserId, callType, threadId } = session;

    // 1. Resolve active Web Push subscriptions & Native Mobile device tokens in parallel
    const [webSubsResult, nativeTokensResult] = await Promise.allSettled([
      PushSubscriptionStore.getActiveSubscriptions(tenantId, targetUserId),
      NativePushStore.getActiveDeviceTokens(tenantId, targetUserId),
    ]);

    const subscriptions =
      webSubsResult.status === "fulfilled" && Array.isArray(webSubsResult.value) ? webSubsResult.value : [];
    const nativeTokens =
      nativeTokensResult.status === "fulfilled" && Array.isArray(nativeTokensResult.value)
        ? nativeTokensResult.value
        : [];

    if (subscriptions.length === 0 && nativeTokens.length === 0) {
      console.log(
        `[IncomingCallPushService] No active Web Push subscriptions or Native device tokens found for user: ${targetUserId}`
      );
      return { attempts: 0, successful: 0, failed: 0, sentCount: 0, failureCount: 0 };
    }

    console.log(
      `[IncomingCallPushService] Dispatching incoming call push to user ${targetUserId}: ${subscriptions.length} web sub(s), ${nativeTokens.length} native device(s)`
    );

    // 2. Build structured, privacy-safe call push payloads (zero private keys or credentials)
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 60000).toISOString(); // 60 seconds ringing TTL
    const actionUrl = `/chat?callId=${encodeURIComponent(callId)}`;
    const resolvedCallerName = callerName || "Colleague";
    const callBody = callType === "video" ? "Incoming Video Call" : "Incoming Voice Call";

    const webPayload = {
      type: "CALL_INCOMING",
      eventType: "CALL_INCOMING",
      schemaVersion: "1.0",
      callId,
      tenantId,
      callerId,
      callerName: resolvedCallerName,
      callerAvatar: callerAvatar || null,
      callType,
      threadId,
      issuedAt,
      expiresAt,
      actionRoute: actionUrl,
    };

    const nativePayload = {
      id: `call_${callId}`,
      tenantId,
      title: resolvedCallerName,
      body: callBody,
      type: "CALL_INCOMING",
      module: "CALL_INCOMING",
      linkTo: actionUrl,
      actionUrl,
      sound: "default",
      channelId: "incoming_calls",
      metadata: {
        callId,
        callerId,
        callerName: resolvedCallerName,
        callerAvatar: callerAvatar || null,
        callType,
        threadId,
        expiresAt,
      },
    };

    // 3. Dispatch Web Push and Native Push independently in parallel
    const dispatchWeb = async (): Promise<{ attempts: number; successful: number; failed: number }> => {
      if (subscriptions.length === 0) {
        return { attempts: 0, successful: 0, failed: 0 };
      }

      let webSuccessful = 0;
      let webFailed = 0;

      await Promise.allSettled(
        subscriptions.map(async (sub) => {
          try {
            const result = await VapidService.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.p256dh,
                  auth: sub.auth,
                },
              },
              webPayload,
              {
                ttl: 45,
                urgency: "high",
                topic: `call_${callId}`,
              }
            );

            if (result.success) {
              webSuccessful++;
            } else {
              webFailed++;
              if (result.isExpired) {
                console.log(`[IncomingCallPushService] Deactivating expired subscription for user: ${targetUserId}`);
                await PushSubscriptionStore.markExpired(targetUserId, sub.endpoint);
              } else {
                console.warn(
                  `[IncomingCallPushService] Push delivery failed to ${sub.endpoint.slice(0, 30)}...: ${result.error}`
                );
              }
            }
          } catch (err: any) {
            webFailed++;
            console.warn(`[IncomingCallPushService] Unexpected web dispatch error: ${err?.message || err}`);
          }
        })
      );

      return { attempts: subscriptions.length, successful: webSuccessful, failed: webFailed };
    };

    const dispatchNative = async (): Promise<{ attempts: number; successful: number; failed: number }> => {
      if (nativeTokens.length === 0) {
        return { attempts: 0, successful: 0, failed: 0 };
      }
      try {
        const res = await NativePushDispatcher.dispatch(nativeTokens, nativePayload);
        return {
          attempts: nativeTokens.length,
          successful: res.sent,
          failed: res.failed,
        };
      } catch (err: any) {
        console.warn(`[IncomingCallPushService] Unexpected native dispatch error: ${err?.message || err}`);
        return {
          attempts: nativeTokens.length,
          successful: 0,
          failed: nativeTokens.length,
        };
      }
    };

    const [webResult, nativeResult] = await Promise.allSettled([dispatchWeb(), dispatchNative()]);

    const webStats =
      webResult.status === "fulfilled"
        ? webResult.value
        : { attempts: subscriptions.length, successful: 0, failed: subscriptions.length };
    const nativeStats =
      nativeResult.status === "fulfilled"
        ? nativeResult.value
        : { attempts: nativeTokens.length, successful: 0, failed: nativeTokens.length };

    const attempts = webStats.attempts + nativeStats.attempts;
    const successful = webStats.successful + nativeStats.successful;
    const failed = webStats.failed + nativeStats.failed;

    return {
      attempts,
      successful,
      failed,
      sentCount: successful,
      failureCount: failed,
    };
  }

  /**
   * Dispatches a cancellation push to both Web Push and Native Mobile devices
   * so clients immediately dismiss the incoming-call notification/screen if the caller hung up or timed out.
   */
  public static async sendCallCancelledPush(session: {
    callId: string;
    tenantId: string;
    targetUserId: string;
    reason?: string;
  }): Promise<{ attempts: number; successful: number; failed: number; sentCount: number }> {
    const { callId, tenantId, targetUserId, reason } = session;

    const [webSubsResult, nativeTokensResult] = await Promise.allSettled([
      PushSubscriptionStore.getActiveSubscriptions(tenantId, targetUserId),
      NativePushStore.getActiveDeviceTokens(tenantId, targetUserId),
    ]);

    const subscriptions =
      webSubsResult.status === "fulfilled" && Array.isArray(webSubsResult.value) ? webSubsResult.value : [];
    const nativeTokens =
      nativeTokensResult.status === "fulfilled" && Array.isArray(nativeTokensResult.value)
        ? nativeTokensResult.value
        : [];

    if (subscriptions.length === 0 && nativeTokens.length === 0) {
      return { attempts: 0, successful: 0, failed: 0, sentCount: 0 };
    }

    const resolvedReason = reason || "Caller cancelled";
    const cancelPayload = {
      type: "CALL_CANCELLED",
      eventType: "CALL_CANCELLED",
      schemaVersion: "1.0",
      callId,
      tenantId,
      reason: resolvedReason,
      timestamp: new Date().toISOString(),
    };

    const nativeCancelPayload = {
      id: `call_cancel_${callId}`,
      tenantId,
      title: "Missed Call",
      body: resolvedReason,
      type: "CALL_CANCELLED",
      module: "CALL_CANCELLED",
      linkTo: "/chat",
      actionUrl: "/chat",
      channelId: "incoming_calls",
      metadata: {
        callId,
        reason: resolvedReason,
      },
    };

    const dispatchWebCancel = async (): Promise<{ attempts: number; successful: number; failed: number }> => {
      if (subscriptions.length === 0) {
        return { attempts: 0, successful: 0, failed: 0 };
      }

      let webSuccessful = 0;
      let webFailed = 0;

      await Promise.allSettled(
        subscriptions.map(async (sub) => {
          try {
            const res = await VapidService.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              cancelPayload,
              {
                ttl: 0, // Deliver immediately or drop if device offline
                urgency: "high",
                topic: `call_${callId}`,
              }
            );
            if (res?.success) webSuccessful++;
            else webFailed++;
          } catch {
            webFailed++;
          }
        })
      );

      return { attempts: subscriptions.length, successful: webSuccessful, failed: webFailed };
    };

    const dispatchNativeCancel = async (): Promise<{ attempts: number; successful: number; failed: number }> => {
      if (nativeTokens.length === 0) {
        return { attempts: 0, successful: 0, failed: 0 };
      }
      try {
        const res = await NativePushDispatcher.dispatch(nativeTokens, nativeCancelPayload);
        return {
          attempts: nativeTokens.length,
          successful: res.sent,
          failed: res.failed,
        };
      } catch {
        return {
          attempts: nativeTokens.length,
          successful: 0,
          failed: nativeTokens.length,
        };
      }
    };

    const [webResult, nativeResult] = await Promise.allSettled([dispatchWebCancel(), dispatchNativeCancel()]);

    const webStats =
      webResult.status === "fulfilled"
        ? webResult.value
        : { attempts: subscriptions.length, successful: 0, failed: subscriptions.length };
    const nativeStats =
      nativeResult.status === "fulfilled"
        ? nativeResult.value
        : { attempts: nativeTokens.length, successful: 0, failed: nativeTokens.length };

    const attempts = webStats.attempts + nativeStats.attempts;
    const successful = webStats.successful + nativeStats.successful;
    const failed = webStats.failed + nativeStats.failed;

    return { attempts, successful, failed, sentCount: successful };
  }
}

// Serverless-safe: keep Web Push deliveries alive until they settle, even when callers fire-and-forget.
const originalSendIncomingCallPush = IncomingCallPushService.sendIncomingCallPush.bind(IncomingCallPushService);
const originalSendCallCancelledPush = IncomingCallPushService.sendCallCancelledPush.bind(IncomingCallPushService);
IncomingCallPushService.sendIncomingCallPush = ((session: Parameters<typeof originalSendIncomingCallPush>[0]) =>
  trackBackgroundTask(originalSendIncomingCallPush(session))) as typeof IncomingCallPushService.sendIncomingCallPush;
IncomingCallPushService.sendCallCancelledPush = ((session: Parameters<typeof originalSendCallCancelledPush>[0]) =>
  trackBackgroundTask(originalSendCallCancelledPush(session))) as typeof IncomingCallPushService.sendCallCancelledPush;
