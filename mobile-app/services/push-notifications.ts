import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import type { Notification, NotificationResponse } from 'expo-notifications';
import { apiRequest } from './api';
import { showAndroidChatConversationNotification } from './live-activities';
import { ensureAndroidNotificationChannels, isExpoGo } from './permissions';
import { deleteSecureItem, getSecureItem, setSecureItem, STORAGE_KEYS } from './storage';

export interface NativeNotificationActionEvent {
  action: 'CALL_HANGUP' | 'CHAT_REPLY' | 'CHAT_MARK_READ' | string;
  callId?: string;
  threadId?: string;
  text?: string;
  notificationId?: number;
}

interface MasterHrmsCallNativeModule {
  showIncomingCallNotification?: (
    callId: string,
    callerName: string,
    callType: string,
    threadId: string
  ) => Promise<boolean> | void;
  dismissIncomingCallNotification?: (callId: string) => void;
  startCallForegroundService?: (callId: string, peerName: string, callType: string) => void;
  stopCallForegroundService?: () => void;
  enterPipMode?: () => Promise<boolean>;
  consumePendingCallIntent?: () => Promise<{
    callId?: string;
    action?: string;
    callerName?: string;
    callType?: string;
    threadId?: string;
  } | null>;
  consumePendingNotificationActions?: () => Promise<NativeNotificationActionEvent[]>;
}

function getNativeCallBridge(): MasterHrmsCallNativeModule | null {
  if (Platform.OS !== 'android' || isExpoGo()) return null;
  const mod = NativeModules?.MasterHrmsCallNative as MasterHrmsCallNativeModule | undefined;
  return mod || null;
}

export function startNativeCallForegroundService(callId: string, peerName: string, callType: 'audio' | 'video'): void {
  try {
    getNativeCallBridge()?.startCallForegroundService?.(callId, peerName, callType);
  } catch {
    // ignore if native module unavailable
  }
}

export function stopNativeCallForegroundService(): void {
  try {
    getNativeCallBridge()?.stopCallForegroundService?.();
  } catch {
    // ignore
  }
}

export async function enterAndroidCallPipMode(): Promise<boolean> {
  try {
    const bridge = getNativeCallBridge();
    if (bridge?.enterPipMode) {
      return Boolean(await bridge.enterPipMode());
    }
  } catch {
    // ignore
  }
  return false;
}

export async function consumePendingAndroidCallIntent(): Promise<{
  callId?: string;
  action?: string;
  callerName?: string;
  callType?: string;
  threadId?: string;
} | null> {
  try {
    const bridge = getNativeCallBridge();
    if (bridge?.consumePendingCallIntent) {
      return (await bridge.consumePendingCallIntent()) || null;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function consumePendingAndroidNotificationActions(): Promise<
  NativeNotificationActionEvent[]
> {
  try {
    const bridge = getNativeCallBridge();
    if (bridge?.consumePendingNotificationActions) {
      return (await bridge.consumePendingNotificationActions()) || [];
    }
  } catch {
    // ignore
  }
  return [];
}

export function subscribeNativeNotificationActions(
  onAction: (event: NativeNotificationActionEvent) => void
): () => void {
  if (Platform.OS !== 'android' || isExpoGo()) {
    return () => {};
  }
  const sub = DeviceEventEmitter.addListener(
    'mhrms:notificationAction',
    (ev: NativeNotificationActionEvent) => {
      if (ev && typeof ev.action === 'string') {
        onAction(ev);
      }
    }
  );
  return () => {
    try {
      sub.remove();
    } catch {
      // ignore cleanup error
    }
  };
}

const PUSH_DEVICE_ID_KEY = 'mhrms_push_device_id';
const REGISTERED_PUSH_TOKEN_KEY = 'mhrms_registered_push_token';
const REGISTERED_PUSH_SESSION_KEY = 'mhrms_registered_push_meta';

let inFlightPushRegistration: Promise<RegisterDevicePushTokenResult> | null = null;
let lastPushAttemptMs = 0;

export type NativePushTokenType = 'expo' | 'fcm' | 'apns';

export interface RegisterDevicePushTokenOptions {
  requestPermissions?: boolean;
  force?: boolean;
}

export interface RegisterDevicePushTokenResult {
  registered: boolean;
  token?: string;
  tokenType?: NativePushTokenType;
  deviceId?: string;
  reason?: string;
}

export interface PushRouterLike {
  push: (href: never) => void;
  replace?: (href: never) => void;
}

type ExpoNotificationsModule = typeof import('expo-notifications');

async function getOrCreatePushDeviceId(): Promise<string> {
  const existing = await getSecureItem(PUSH_DEVICE_ID_KEY);
  if (existing && existing.trim().length > 0) {
    return existing.trim();
  }

  let generated: string;
  try {
    generated = `mhrms_${Crypto.randomUUID()}`;
  } catch {
    generated = `mhrms_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
  await setSecureItem(PUSH_DEVICE_ID_KEY, generated);
  return generated;
}

function getEasProjectId(): string | undefined {
  const easConfigId = (Constants.easConfig as { projectId?: unknown } | null)?.projectId;
  if (typeof easConfigId === 'string' && easConfigId.trim().length > 0) {
    return easConfigId.trim();
  }
  const extraEasId = (
    Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined
  )?.eas?.projectId;
  if (typeof extraEasId === 'string' && extraEasId.trim().length > 0) {
    return extraEasId.trim();
  }
  const envEasId =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_EAS_PROJECT_ID : undefined;
  if (typeof envEasId === 'string' && envEasId.trim().length > 0) {
    return envEasId.trim();
  }
  return undefined;
}

export interface PushConfigDiagnostics {
  hasEasProjectId: boolean;
  source: 'easConfig' | 'expoConfig.extra.eas' | 'env' | 'none';
  platform: string;
  isExpoGoRuntime: boolean;
  nativeFallbackSupported: boolean;
}

export function getPushConfigDiagnostics(): PushConfigDiagnostics {
  const easConfigId = (Constants.easConfig as { projectId?: unknown } | null)?.projectId;
  const extraEasId = (
    Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined
  )?.eas?.projectId;
  const envEasId =
    typeof process !== 'undefined' ? process.env?.EXPO_PUBLIC_EAS_PROJECT_ID : undefined;

  let source: PushConfigDiagnostics['source'] = 'none';
  if (typeof easConfigId === 'string' && easConfigId.trim().length > 0) {
    source = 'easConfig';
  } else if (typeof extraEasId === 'string' && extraEasId.trim().length > 0) {
    source = 'expoConfig.extra.eas';
  } else if (typeof envEasId === 'string' && envEasId.trim().length > 0) {
    source = 'env';
  }

  return {
    hasEasProjectId: source !== 'none',
    source,
    platform: Platform.OS,
    isExpoGoRuntime: isExpoGo(),
    nativeFallbackSupported: Platform.OS === 'android' || Platform.OS === 'ios',
  };
}

function isPermissionGranted(perms: {
  granted?: boolean;
  status?: string;
  ios?: { status?: number };
}): boolean {
  const iosStatus = perms.ios?.status;
  return Boolean(
    perms.granted ||
      perms.status === 'granted' ||
      iosStatus === 2 ||
      iosStatus === 3 ||
      iosStatus === 4
  );
}

/**
 * Acquires the device's Expo Push Token (preferred) or native FCM/APNs token
 * and registers it with POST /api/notifications/push/device-token.
 * Skips cleanly on Web and Android Expo Go without throwing.
 */
export async function registerDevicePushToken(
  options: RegisterDevicePushTokenOptions = {}
): Promise<RegisterDevicePushTokenResult> {
  if (Platform.OS === 'web') {
    return { registered: false, reason: 'web-unsupported' };
  }

  if (isExpoGo()) {
    return { registered: false, reason: 'expo-go-unsupported' };
  }

  if (inFlightPushRegistration) {
    return inFlightPushRegistration;
  }

  const now = Date.now();
  if (!options.requestPermissions && now - lastPushAttemptMs < 15000) {
    return { registered: false, reason: 'debounced' };
  }
  lastPushAttemptMs = now;

  const task = (async (): Promise<RegisterDevicePushTokenResult> => {
    const authToken = await getSecureItem(STORAGE_KEYS.AUTH_TOKEN);
    if (!authToken) {
      return { registered: false, reason: 'unauthenticated' };
    }

    try {
      const Notifications = await import('expo-notifications');

      if (Platform.OS === 'android') {
        await ensureAndroidNotificationChannels();
      }

      let perms = await Notifications.getPermissionsAsync();
      if (!isPermissionGranted(perms) && options.requestPermissions) {
        perms = await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
      }

      if (!isPermissionGranted(perms)) {
        return { registered: false, reason: 'permission-denied' };
      }

      let token: string | undefined;
      let tokenType: NativePushTokenType | undefined;

      const projectId = getEasProjectId();

      if (projectId) {
        try {
          const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
          if (expoToken?.data && typeof expoToken.data === 'string') {
            token = expoToken.data;
            tokenType = 'expo';
          }
        } catch {
          // Fallback to native FCM/APNs token below
        }
      }

      if (!token) {
        try {
          const deviceToken = await Notifications.getDevicePushTokenAsync();
          if (deviceToken?.data && typeof deviceToken.data === 'string') {
            token = deviceToken.data;
            tokenType = Platform.OS === 'ios' ? 'apns' : 'fcm';
          }
        } catch {
          // Simulators or unconfigured builds may not yield a device push token
        }
      }

      if (!token && !projectId) {
        try {
          const expoToken = await Notifications.getExpoPushTokenAsync();
          if (expoToken?.data && typeof expoToken.data === 'string') {
            token = expoToken.data;
            tokenType = 'expo';
          }
        } catch {
          // ignore
        }
      }

      if (!token || !tokenType) {
        return { registered: false, reason: 'token-unavailable' };
      }

      const deviceId = await getOrCreatePushDeviceId();
      const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';
      const appVersion = Constants.expoConfig?.version || '2.0.6';

      // P0-NOTIF-007: Include userId + tenantId in push session metadata so switching user/tenant ALWAYS re-registers!
      const { useAppStore } = await import('@/store/app-store');
      const activeUser = useAppStore.getState().user;
      const currentUserId = activeUser?.id || '';
      const currentTenantId = activeUser?.tenantId || '';

      // Avoid duplicate POST /api/notifications/push/device-token storms (Android getDevicePushTokenAsync
      // re-emits addPushTokenListener on every read); only re-POST if token/device/user/tenant changed or >12h old.
      const [prevToken, prevMetaRaw] = await Promise.all([
        getSecureItem(REGISTERED_PUSH_TOKEN_KEY),
        getSecureItem(REGISTERED_PUSH_SESSION_KEY),
      ]);
      if (prevToken === token && prevMetaRaw && !options.force) {
        try {
          const prevMeta = JSON.parse(prevMetaRaw) as {
            at?: number;
            deviceId?: string;
            userId?: string;
            tenantId?: string;
          };
          if (
            prevMeta.deviceId === deviceId &&
            prevMeta.userId === currentUserId &&
            prevMeta.tenantId === currentTenantId &&
            typeof prevMeta.at === 'number' &&
            Date.now() - prevMeta.at < 12 * 60 * 60 * 1000
          ) {
            return {
              registered: true,
              token,
              tokenType,
              deviceId,
            };
          }
        } catch {
          // re-register cleanly if stored metadata is malformed
        }
      }

      await apiRequest('/api/notifications/push/device-token', {
        method: 'POST',
        body: {
          token,
          platform,
          tokenType,
          deviceId,
          appVersion,
        },
      });

      await Promise.all([
        setSecureItem(REGISTERED_PUSH_TOKEN_KEY, token),
        setSecureItem(
          REGISTERED_PUSH_SESSION_KEY,
          JSON.stringify({
            userId: currentUserId,
            tenantId: currentTenantId,
            deviceId,
            at: Date.now(),
          })
        ),
      ]);

      return {
        registered: true,
        token,
        tokenType,
        deviceId,
      };
    } catch (err: unknown) {
      return {
        registered: false,
        reason: err instanceof Error ? err.message : 'push-registration-failed',
      };
    }
  })();

  inFlightPushRegistration = task;
  try {
    return await task;
  } finally {
    if (inFlightPushRegistration === task) {
      inFlightPushRegistration = null;
    }
  }
}

/**
 * Revokes the current device push token on sign-out via DELETE /api/notifications/push/device-token.
 */
export async function revokeDevicePushToken(): Promise<{ revoked: boolean }> {
  const [token, deviceId] = await Promise.all([
    getSecureItem(REGISTERED_PUSH_TOKEN_KEY),
    getSecureItem(PUSH_DEVICE_ID_KEY),
  ]);

  if (!token && !deviceId) {
    return { revoked: false };
  }

  try {
    await apiRequest('/api/notifications/push/device-token', {
      method: 'DELETE',
      body: {
        ...(token ? { token } : {}),
        ...(deviceId ? { deviceId } : {}),
      },
    });
    return { revoked: true };
  } catch {
    return { revoked: false };
  } finally {
    await Promise.all([
      deleteSecureItem(REGISTERED_PUSH_TOKEN_KEY),
      deleteSecureItem(REGISTERED_PUSH_SESSION_KEY),
    ]);
  }
}

interface ParsedNotificationPayload {
  type: string;
  module: string;
  notificationId?: string;
  globalNotificationId?: string;
  tenantContext?: string;
  callId?: string;
  threadId?: string;
  actionUrl?: string;
}

function readQueryParam(rawUrl: string | undefined, key: string): string | undefined {
  if (!rawUrl) return undefined;
  const queryIdx = rawUrl.indexOf('?');
  if (queryIdx === -1) return undefined;
  const search = rawUrl.slice(queryIdx + 1);
  const pairs = search.split('&');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    const k = eqIdx === -1 ? pair : pair.slice(0, eqIdx);
    if (decodeURIComponent(k) === key) {
      const v = eqIdx === -1 ? '' : pair.slice(eqIdx + 1);
      const decoded = decodeURIComponent(v).trim();
      return decoded.length > 0 ? decoded : undefined;
    }
  }
  return undefined;
}

function asNonEmptyString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : undefined;
}

function parseNotificationData(raw: unknown): ParsedNotificationPayload {
  const data =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : ({} as Record<string, unknown>);

  const rawType = asNonEmptyString(data.type) || asNonEmptyString(data.eventType) || '';
  const rawModule = asNonEmptyString(data.module) || '';
  const notificationId = asNonEmptyString(data.notificationId) || asNonEmptyString(data.id);
  const globalNotificationId = asNonEmptyString(data.globalNotificationId);
  const tenantContext = asNonEmptyString(data.tenantContext) || asNonEmptyString(data.tenantId);
  const actionUrl = asNonEmptyString(data.actionUrl) || asNonEmptyString(data.linkTo);

  let callId = asNonEmptyString(data.callId) || readQueryParam(actionUrl, 'callId');
  let threadId =
    asNonEmptyString(data.threadId) ||
    readQueryParam(actionUrl, 'threadId') ||
    readQueryParam(actionUrl, 'thread');

  if (!threadId && actionUrl) {
    const cleanPath = actionUrl.split('?')[0];
    const match = cleanPath.match(/^\/(?:me\/)?chat\/([^/]+)$/);
    if (match?.[1]) {
      threadId = decodeURIComponent(match[1]);
    }
  }

  if (!callId && typeof data.metadata === 'string') {
    try {
      const parsedMeta = JSON.parse(data.metadata) as Record<string, unknown>;
      callId = asNonEmptyString(parsedMeta.callId);
      if (!threadId) threadId = asNonEmptyString(parsedMeta.threadId);
    } catch {
      // Ignore malformed JSON metadata
    }
  }

  return {
    type: rawType,
    module: rawModule,
    notificationId,
    globalNotificationId,
    tenantContext,
    callId,
    threadId,
    actionUrl,
  };
}

async function dismissCallNotifications(
  Notifications: ExpoNotificationsModule,
  callId?: string,
  directIdentifier?: string
): Promise<void> {
  if (directIdentifier) {
    await Notifications.dismissNotificationAsync(directIdentifier).catch(() => {});
  }
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const item of presented) {
      const parsed = parseNotificationData(item.request.content.data);
      const isCallPayload =
        parsed.type === 'CALL_INCOMING' || parsed.type === 'CALL_CANCELLED';
      if ((callId && parsed.callId === callId) || (!callId && isCallPayload)) {
        await Notifications.dismissNotificationAsync(item.request.identifier).catch(() => {});
      }
    }
  } catch {
    // getPresentedNotificationsAsync unsupported on older Android APIs
  }
}

function isChatNotification(parsed: ParsedNotificationPayload): boolean {
  const t = parsed.type.toUpperCase();
  const m = parsed.module.toUpperCase();
  if (t === 'CHAT' || t === 'CHAT_MESSAGE' || t === 'CHAT_MISSED_CALL' || m === 'CHAT') {
    return true;
  }
  if (parsed.threadId) return true;
  if (parsed.actionUrl && (parsed.actionUrl.startsWith('/chat') || parsed.actionUrl.startsWith('/me/chat'))) {
    return true;
  }
  return false;
}

export const INCOMING_CALL_CATEGORY_ID = 'INCOMING_CALL';
export const INCOMING_CALL_ACTION_ACCEPT = 'ACCEPT_CALL';
export const INCOMING_CALL_ACTION_DECLINE = 'DECLINE_CALL';
export const AI_TASK_CHECKIN_CATEGORY_ID = 'AI_TASK_CHECKIN';
export const AI_CHECKIN_ACTION_ON_TRACK = 'AI_CHECKIN_ON_TRACK';
export const AI_CHECKIN_ACTION_DONE = 'AI_CHECKIN_DONE';
export const AI_CHECKIN_ACTION_BLOCKED = 'AI_CHECKIN_BLOCKED';
export const AI_CHECKIN_ACTION_VOICE = 'AI_CHECKIN_VOICE';
const ONGOING_CALL_NOTIFICATION_ID = 'mhrms_ongoing_active_call';

let callCategoryRegistered = false;
let aiCheckinCategoryRegistered = false;

async function ensureAiTaskCheckinCategory(Notifications: ExpoNotificationsModule): Promise<void> {
  if (aiCheckinCategoryRegistered || Platform.OS === 'web') return;
  aiCheckinCategoryRegistered = true;
  try {
    await Notifications.setNotificationCategoryAsync(AI_TASK_CHECKIN_CATEGORY_ID, [
      {
        identifier: AI_CHECKIN_ACTION_ON_TRACK,
        buttonTitle: 'On track',
        options: { opensAppToForeground: false },
      },
      {
        identifier: AI_CHECKIN_ACTION_DONE,
        buttonTitle: 'Done',
        options: { opensAppToForeground: false },
      },
      {
        identifier: AI_CHECKIN_ACTION_BLOCKED,
        buttonTitle: 'Still blocked',
        options: { isDestructive: true, opensAppToForeground: true },
      },
      {
        identifier: AI_CHECKIN_ACTION_VOICE,
        buttonTitle: 'Reply by voice',
        options: { opensAppToForeground: true },
      },
    ]);
  } catch {
    // ignore if unsupported on runtime
  }
}

export async function presentAiTaskCheckinLocalNotification(payload: {
  taskId: string;
  projectId: string;
  title: string;
  dueLabel?: string;
}): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    const Notifications = await import('expo-notifications');
    if (Platform.OS === 'android') {
      await ensureAndroidNotificationChannels();
    }
    await ensureAiTaskCheckinCategory(Notifications);
    const perms = await Notifications.getPermissionsAsync();
    if (!isPermissionGranted(perms)) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `AI Check-in: ${payload.title}`,
        body: payload.dueLabel
          ? `Due ${payload.dueLabel} · Quick update without opening the app.`
          : 'Tap an action to update progress or reply by voice.',
        categoryIdentifier: AI_TASK_CHECKIN_CATEGORY_ID,
        data: {
          type: 'AI_TASK_CHECKIN',
          taskId: payload.taskId,
          projectId: payload.projectId,
          actionUrl: `/projects?project=${encodeURIComponent(payload.projectId)}`,
        },
      },
      trigger: null,
    });
  } catch {
    // ignore on unsupported runtimes
  }
}

async function ensureIncomingCallCategory(Notifications: ExpoNotificationsModule): Promise<void> {
  if (callCategoryRegistered || Platform.OS === 'web') return;
  callCategoryRegistered = true;
  try {
    await Notifications.setNotificationCategoryAsync(INCOMING_CALL_CATEGORY_ID, [
      {
        identifier: INCOMING_CALL_ACTION_ACCEPT,
        buttonTitle: 'Accept',
        options: { opensAppToForeground: true },
      },
      {
        identifier: INCOMING_CALL_ACTION_DECLINE,
        buttonTitle: 'Decline',
        options: { isDestructive: true, opensAppToForeground: false },
      },
    ]);
  } catch {
    // ignore if unsupported on runtime
  }
}

export async function presentIncomingCallLocalNotification(payload: {
  callId: string;
  callerName: string;
  callType: 'audio' | 'video';
  isGroupCall?: boolean;
  groupName?: string | null;
  threadId?: string | null;
}): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      const g = globalThis as unknown as {
        Notification?: {
          permission?: string;
          new (title: string, opts?: Record<string, unknown>): { close?: () => void };
        };
      };
      if (g.Notification && g.Notification.permission === 'granted') {
        const title = payload.isGroupCall
          ? `${payload.groupName || 'Group Meeting'}`
          : payload.callerName;
        new g.Notification(`Incoming ${payload.callType === 'video' ? 'Video' : 'Voice'} Call`, {
          body: `${title} is calling you on Master HRMS`,
          tag: `incoming_call_${payload.callId}`,
          requireInteraction: true,
        });
      }
    } catch {
      // ignore web notification errors
    }
    return;
  }

  if (isExpoGo()) {
    return;
  }

  try {
    const Notifications = await import('expo-notifications');
    if (Platform.OS === 'android') {
      await ensureAndroidNotificationChannels();
    }
    await ensureIncomingCallCategory(Notifications);

    let perms = await Notifications.getPermissionsAsync();
    if (!isPermissionGranted(perms)) {
      perms = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
    }
    if (!isPermissionGranted(perms)) return;

    // On native Android APK, use our native Full-Screen Intent + CallStyle notification helper
    // so incoming calls wake the screen and appear over other apps!
    const nativeBridge = getNativeCallBridge();
    if (nativeBridge?.showIncomingCallNotification) {
      const displayCaller = payload.isGroupCall
        ? `${payload.groupName || 'Group Meeting'} (${payload.callerName})`
        : payload.callerName;
      await nativeBridge.showIncomingCallNotification(
        payload.callId,
        displayCaller,
        payload.callType,
        payload.threadId || ''
      );
      return;
    }

    const label = payload.callType === 'video' ? 'Video Call' : 'Voice Call';
    const title = payload.isGroupCall
      ? `${payload.groupName || 'Group Meeting'} · Incoming ${label}`
      : `Incoming ${label}`;
    const body = payload.isGroupCall
      ? `${payload.callerName} invited you to join`
      : `${payload.callerName} is calling you`;

    await Notifications.scheduleNotificationAsync({
      identifier: `incoming_call_${payload.callId}`,
      content: {
        title,
        body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        categoryIdentifier: INCOMING_CALL_CATEGORY_ID,
        sticky: true,
        autoDismiss: false,
        data: {
          type: 'CALL_INCOMING',
          callId: payload.callId,
          callType: payload.callType,
          callerName: payload.callerName,
          isGroupCall: Boolean(payload.isGroupCall),
          threadId: payload.threadId || undefined,
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'incoming_calls' } : null,
    });
  } catch {
    // ignore local notification failure
  }
}

export async function dismissIncomingCallLocalNotification(callId?: string): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    getNativeCallBridge()?.dismissIncomingCallNotification?.(callId || '');
  } catch {
    // ignore
  }
  try {
    const Notifications = await import('expo-notifications');
    const directId = callId ? `incoming_call_${callId}` : undefined;
    if (directId) {
      await Notifications.cancelScheduledNotificationAsync(directId).catch(() => {});
    }
    await dismissCallNotifications(Notifications, callId, directId);
  } catch {
    // ignore
  }
}

export async function presentChatMessageLocalNotification(payload: {
  threadId: string;
  senderName: string;
  body: string;
  messageId?: string;
  conversationTitle?: string;
  isGroup?: boolean;
  selfName?: string;
}): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    const Notifications = await import('expo-notifications');
    if (Platform.OS === 'android') {
      await ensureAndroidNotificationChannels();
    }
    const perms = await Notifications.getPermissionsAsync();
    if (!isPermissionGranted(perms)) return;

    if (Platform.OS === 'android') {
      const handledByNative = await showAndroidChatConversationNotification({
        threadId: payload.threadId,
        senderName: payload.senderName || 'New Message',
        body: payload.body || 'Sent you a message',
        conversationTitle: payload.conversationTitle,
        isGroup: payload.isGroup,
        selfName: payload.selfName,
        deepLinkUrl: `masterhrms:///chat/${encodeURIComponent(payload.threadId)}`,
      });
      if (handledByNative) return;
    }

    await Notifications.scheduleNotificationAsync({
      identifier: `chat_msg_${payload.messageId || Date.now()}`,
      content: {
        title: payload.senderName || 'New Message',
        body: payload.body || 'Sent you a message',
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: {
          type: 'CHAT_MESSAGE',
          module: 'CHAT',
          threadId: payload.threadId,
          actionUrl: `/chat/${encodeURIComponent(payload.threadId)}`,
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'chat_messages' } : null,
    });
  } catch {
    // ignore local notification failure
  }
}

export async function presentOngoingCallNotification(payload: {
  callId: string;
  name: string;
  callType: 'audio' | 'video';
}): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    if (Platform.OS === 'android') {
      startNativeCallForegroundService(payload.callId, payload.name, payload.callType);
      return;
    }

    const Notifications = await import('expo-notifications');
    const perms = await Notifications.getPermissionsAsync();
    if (!isPermissionGranted(perms)) return;

    await Notifications.scheduleNotificationAsync({
      identifier: ONGOING_CALL_NOTIFICATION_ID,
      content: {
        title: `Ongoing ${payload.callType === 'video' ? 'Video' : 'Voice'} Call`,
        body: `${payload.name} · Tap to return to call`,
        sound: false,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        sticky: true,
        autoDismiss: false,
        data: {
          type: 'CALL_ACTIVE',
          callId: payload.callId,
        },
      },
      trigger: null,
    });
  } catch {
    // ignore
  }
}

export async function dismissOngoingCallNotification(): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo()) return;
  try {
    const Notifications = await import('expo-notifications');
    await Notifications.cancelScheduledNotificationAsync(ONGOING_CALL_NOTIFICATION_ID).catch(() => {});
    await Notifications.dismissNotificationAsync(ONGOING_CALL_NOTIFICATION_ID).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Subscribes to foreground notifications (auto-dismissing CALL_CANCELLED) and
 * notification tap responses (routing CALL_INCOMING -> /chat?callId=...,
 * CALL_ACTIVE -> restore minimized call, CALL_CANCELLED -> dismiss, and chat messages -> /chat/[threadId]).
 */
export function subscribePushNotificationTaps(
  router: PushRouterLike,
  handlers?: {
    onAcceptIncomingCall?: (callId?: string) => void;
    onDeclineIncomingCall?: (callId?: string) => void;
    onResumeActiveCall?: () => void;
  }
): () => void {
  if (Platform.OS === 'web' || isExpoGo()) {
    return () => {};
  }

  let disposed = false;
  const subscriptions: { remove: () => void }[] = [];
  const handledResponseIds = new Set<string>();

  const handleResponse = async (
    Notifications: ExpoNotificationsModule,
    response: NotificationResponse | null
  ) => {
    if (!response || disposed) return;
    const reqId = response.notification.request.identifier;
    const actionId = response.actionIdentifier;
    const dedupeKey = `${reqId}:${actionId}`;
    if (handledResponseIds.has(dedupeKey)) return;
    handledResponseIds.add(dedupeKey);

    const parsed = parseNotificationData(response.notification.request.content.data);
    const rawData = (response.notification.request.content.data || {}) as Record<string, unknown>;
    const upperType = parsed.type.toUpperCase();

    if (upperType === 'CALL_CANCELLED') {
      await dismissCallNotifications(Notifications, parsed.callId, reqId);
      return;
    }

    // GAP-M042: Top-level cold-start hydration & authentication gate so AI_TASK_CHECKIN, CALL_INCOMING,
    // chat, targetNotifId, and actionUrl taps wait cleanly until auth + RBAC context hydrate!
    const { useAppStore } = await import('@/store/app-store');
    const { resolveAuthorizedMobileDeepLink } = await import('@/utils/notification-deep-link');
    const state = useAppStore.getState();

    if (!state.token || !state.user?.authContextHydrated) {
      let pendingRoute = '/ess/notifications';
      if (
        upperType === 'AI_TASK_CHECKIN' ||
        actionId === AI_CHECKIN_ACTION_ON_TRACK ||
        actionId === AI_CHECKIN_ACTION_DONE ||
        actionId === AI_CHECKIN_ACTION_BLOCKED ||
        actionId === AI_CHECKIN_ACTION_VOICE
      ) {
        const projectId = typeof rawData.projectId === 'string' ? rawData.projectId : '';
        pendingRoute =
          actionId === AI_CHECKIN_ACTION_VOICE
            ? '/(tabs)/copilot?capture=voice'
            : projectId
              ? `/apps/projects/${encodeURIComponent(projectId)}`
              : '/(tabs)/copilot?tab=digest';
      } else if (upperType === 'CALL_INCOMING') {
        pendingRoute = parsed.callId
          ? `/chat?callId=${encodeURIComponent(parsed.callId)}`
          : '/chat';
      } else if (isChatNotification(parsed)) {
        pendingRoute = parsed.threadId
          ? `/chat/${encodeURIComponent(parsed.threadId)}`
          : parsed.callId
            ? `/chat?callId=${encodeURIComponent(parsed.callId)}`
            : '/chat';
      } else if (parsed.actionUrl) {
        pendingRoute = parsed.actionUrl;
      }
      state.setPendingDeepLink(pendingRoute);
      return;
    }

    // P1-NOTIF-006: Drop cross-tenant push notification taps cleanly
    if (parsed.tenantContext && state.user.tenantId && parsed.tenantContext !== state.user.tenantId) {
      router.push('/ess/notifications' as never);
      return;
    }

    if (
      upperType === 'AI_TASK_CHECKIN' ||
      actionId === AI_CHECKIN_ACTION_ON_TRACK ||
      actionId === AI_CHECKIN_ACTION_DONE ||
      actionId === AI_CHECKIN_ACTION_BLOCKED ||
      actionId === AI_CHECKIN_ACTION_VOICE
    ) {
      const taskId = typeof rawData.taskId === 'string' ? rawData.taskId : '';
      const projectId = typeof rawData.projectId === 'string' ? rawData.projectId : '';
      if (actionId === AI_CHECKIN_ACTION_VOICE) {
        router.push('/(tabs)/copilot?capture=voice' as never);
        return;
      }
      if (taskId && projectId) {
        try {
          const { hrmsApi } = await import('./hrms-api');
          if (actionId === AI_CHECKIN_ACTION_DONE) {
            await hrmsApi.updateMobileProjectTask(projectId, taskId, { status: 'done' });
            return;
          }
          if (actionId === AI_CHECKIN_ACTION_ON_TRACK) {
            await hrmsApi.updateMobileProjectTask(projectId, taskId, { status: 'in_progress' });
            return;
          }
          if (actionId === AI_CHECKIN_ACTION_BLOCKED) {
            await hrmsApi.updateMobileProjectTask(projectId, taskId, { status: 'blocked' }).catch(() => {});
            router.push(`/apps/projects/${encodeURIComponent(projectId)}` as never);
            return;
          }
        } catch {
          // Fall back to project or copilot screen cleanly
        }
      }
      router.push(
        (projectId ? `/apps/projects/${encodeURIComponent(projectId)}` : '/(tabs)/copilot?tab=digest') as never
      );
      return;
    }

    if (upperType === 'CALL_ACTIVE') {
      handlers?.onResumeActiveCall?.();
      return;
    }

    if (upperType === 'CALL_INCOMING') {
      await dismissCallNotifications(Notifications, parsed.callId, reqId);
      if (actionId === INCOMING_CALL_ACTION_DECLINE) {
        handlers?.onDeclineIncomingCall?.(parsed.callId);
        return;
      }
      if (actionId === INCOMING_CALL_ACTION_ACCEPT) {
        handlers?.onAcceptIncomingCall?.(parsed.callId);
      }
      const target = parsed.callId
        ? `/chat?callId=${encodeURIComponent(parsed.callId)}`
        : '/chat';
      router.push(target as never);
      return;
    }

    if (isChatNotification(parsed)) {
      if (parsed.threadId) {
        router.push(`/chat/${encodeURIComponent(parsed.threadId)}` as never);
      } else if (parsed.callId) {
        router.push(`/chat?callId=${encodeURIComponent(parsed.callId)}` as never);
      } else {
        router.push('/chat' as never);
      }
      return;
    }

    // Global / platform notification tap: fetch authenticated details from backend, validate tenant & expiry
    const targetNotifId = parsed.globalNotificationId || parsed.notificationId;
    if (targetNotifId) {
      try {
        const { hrmsApi } = await import('./hrms-api');
        const { useBroadcastPopupStore } = await import('@/store/broadcast-popup-store');
        const detail = await hrmsApi.getPlatformNotificationDetail(targetNotifId);
        if (detail && detail.id) {
          void hrmsApi.markNotificationRead(detail.id).catch(() => {});
          if (!detail.isExpired) {
            useBroadcastPopupStore.getState().openPopup(detail);
            router.push('/sheets/broadcast-popup' as never);
            return;
          }
          // Expired notification: land cleanly on notifications center without crashing
          router.push('/ess/notifications' as never);
          return;
        }
      } catch {
        // Unauthorized / cross-tenant / deleted notification -> fall back safely to notification inbox
        router.push('/ess/notifications' as never);
        return;
      }
    }

    if (parsed.actionUrl) {
      const { isHrUser } = await import('@/utils/roles');
      const { resolveCalendarDeepLink } = await import('@/utils/calendar');
      const canUseHrRoutes = state.activeWorkspaceMode === 'hr' && isHrUser(state.user);
      const calendarResolved = parsed.actionUrl.startsWith('/')
        ? resolveCalendarDeepLink(parsed.actionUrl, canUseHrRoutes)
        : parsed.actionUrl;
      const verdict = resolveAuthorizedMobileDeepLink(
        calendarResolved,
        parsed.tenantContext,
        state.user,
        state.activeWorkspaceMode,
        state.mobileBootstrap
      );
      router.push(verdict.route as never);
    }
  };

  void (async () => {
    try {
      const Notifications = await import('expo-notifications');
      if (disposed) return;
      await ensureAiTaskCheckinCategory(Notifications);

      Notifications.setNotificationHandler({
        handleNotification: async (notification: Notification) => {
          const parsed = parseNotificationData(notification.request.content.data);
          if (parsed.type.toUpperCase() === 'CALL_CANCELLED') {
            return {
              shouldShowBanner: false,
              shouldShowList: false,
              shouldPlaySound: false,
              shouldSetBadge: false,
            };
          }
          return {
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
          };
        },
      });

      const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
        if (disposed) return;
        const parsed = parseNotificationData(notification.request.content.data);
        if (parsed.type.toUpperCase() === 'CALL_CANCELLED') {
          void dismissCallNotifications(
            Notifications,
            parsed.callId,
            notification.request.identifier
          );
        }
      });
      subscriptions.push(receivedSub);

      const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        void handleResponse(Notifications, response);
      });
      subscriptions.push(responseSub);

      // Re-register ONLY when OS actually rotates to a new FCM/APNs push token string
      if (typeof Notifications.addPushTokenListener === 'function') {
        const tokenSub = Notifications.addPushTokenListener((ev) => {
          if (disposed) return;
          const nextData = typeof ev?.data === 'string' ? ev.data : '';
          void getSecureItem(REGISTERED_PUSH_TOKEN_KEY).then((prev) => {
            if (!disposed && nextData && nextData !== prev) {
              void registerDevicePushToken({ requestPermissions: false, force: true }).catch(() => {});
            }
          });
        });
        subscriptions.push(tokenSub);
      }

      const lastResponse = await Notifications.getLastNotificationResponseAsync();
      if (lastResponse && !disposed) {
        await handleResponse(Notifications, lastResponse);
        await Notifications.clearLastNotificationResponseAsync?.().catch(() => {});
      }
    } catch {
      // Guard against runtimes where remote notifications are unavailable (e.g. Expo Go)
    }
  })();

  return () => {
    disposed = true;
    for (const sub of subscriptions) {
      try {
        sub.remove();
      } catch {
        // ignore cleanup error
      }
    }
  };
}
