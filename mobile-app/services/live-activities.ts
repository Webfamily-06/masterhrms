import { NativeModules, Platform, TurboModuleRegistry, type TurboModule } from 'react-native';
import { isExpoGo } from '@/services/permissions';
import type {
  DynamicIslandBreakState,
  DynamicIslandTask,
  NativeLiveCapabilityState,
  VoiceRecordingState,
} from '@/store/dynamic-island-store';
import type { CallSessionState, GroupMeetingState, IncomingCallPayload } from '@/types/chat';

export type NativeLiveActivityMode =
  | 'hidden'
  | 'incoming_call'
  | 'ongoing_call'
  | 'group_call'
  | 'screen_sharing'
  | 'voice_recording'
  | 'transfer'
  | 'break'
  | 'timer';

export interface NativeLiveActivityPayload {
  id: string;
  mode: NativeLiveActivityMode;
  title: string;
  subtitle: string;
  shortText: string;
  accentHex: string;
  timerStartMs: number;
  progress: number;
  deepLinkUrl: string;
}

export interface LiveActivityResolverInput {
  isAuthenticated: boolean;
  isLocked: boolean;
  shiftState: {
    checkedIn: boolean;
    checkInTime: string | null;
    checkOutTime: string | null;
    mode: 'office_gps' | 'selfie_smart' | 'field_visit' | 'wfh';
  };
  breakState: DynamicIslandBreakState;
  incomingCall: IncomingCallPayload | null;
  activeCall: CallSessionState | null;
  activeGroupMeeting: GroupMeetingState | null;
  voiceRecording: VoiceRecordingState;
  tasks: Record<string, DynamicIslandTask>;
}

function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatShiftModeLabel(mode: 'office_gps' | 'selfie_smart' | 'field_visit' | 'wfh'): string {
  switch (mode) {
    case 'selfie_smart':
      return 'Selfie AI';
    case 'field_visit':
      return 'Field Visit';
    case 'wfh':
      return 'WFH';
    default:
      return 'Office GPS';
  }
}

/**
 * Pure priority selector translating real workspace state into OS-level
 * Dynamic Island (iOS ActivityKit) / Live Alerts Capsule (Realme/Android) payloads.
 * Returns null when no live function is active or session is locked/signed out.
 */
export function resolveNativeLiveActivityPayload(
  input: LiveActivityResolverInput
): NativeLiveActivityPayload | null {
  if (!input.isAuthenticated || input.isLocked) {
    return null;
  }

  // 1. Incoming Call
  if (input.incomingCall) {
    const c = input.incomingCall;
    const title = c.isGroupCall ? c.groupName || 'Group Meeting' : c.callerName || 'Incoming Call';
    return {
      id: `incoming-${c.callId}`,
      mode: 'incoming_call',
      title,
      subtitle: c.callType === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call',
      shortText: 'CALL',
      accentHex: '#16A34A',
      timerStartMs: c.receivedAt || 0,
      progress: -1,
      deepLinkUrl: 'masterhrms:///chat',
    };
  }

  // 2. Screen Sharing or Active 1:1 / Group Call
  const ongoingCall = input.activeCall;
  const ongoingGroup = input.activeGroupMeeting;
  if (ongoingCall || ongoingGroup) {
    const isSharing = Boolean(ongoingCall?.isScreenSharing || ongoingGroup?.isScreenSharing);
    const isGroup = Boolean(ongoingGroup);
    const callId = ongoingCall?.callId || ongoingGroup?.callId || 'live';
    const targetName = ongoingCall ? ongoingCall.targetName : ongoingGroup?.groupName || 'Meeting';
    const isMuted = Boolean(ongoingCall?.isMuted || ongoingGroup?.isMuted);

    return {
      id: `${isSharing ? 'share' : isGroup ? 'group' : 'call'}-${callId}`,
      mode: isSharing ? 'screen_sharing' : isGroup ? 'group_call' : 'ongoing_call',
      title: isSharing ? `Sharing · ${targetName}` : targetName,
      subtitle: isSharing
        ? 'Live screen share active'
        : `${isGroup ? 'Group Meeting' : ongoingCall?.callType === 'video' ? 'Video Call' : 'Voice Call'}${isMuted ? ' · Muted' : ''}`,
      shortText: isSharing ? 'SHARE' : 'LIVE',
      accentHex: isSharing ? '#3B82F6' : isMuted ? '#F59E0B' : '#22C55E',
      timerStartMs: ongoingCall?.startedAt || ongoingGroup?.startedAt || 0,
      progress: -1,
      deepLinkUrl: 'masterhrms:///chat',
    };
  }

  // 3. Active Voice Note Recording
  if (input.voiceRecording.active) {
    return {
      id: 'voice-rec',
      mode: 'voice_recording',
      title: input.voiceRecording.label || 'Voice Note',
      subtitle: input.voiceRecording.paused ? 'Recording paused' : 'Recording audio...',
      shortText: 'REC',
      accentHex: '#EF4444',
      timerStartMs: input.voiceRecording.paused ? 0 : input.voiceRecording.startedAtMs,
      progress: -1,
      deepLinkUrl: 'masterhrms:///chat',
    };
  }

  // 4. Active Upload / Download Transfer Progress
  const runningTask = Object.values(input.tasks)
    .filter((t) => t.status === 'running' || t.status === 'processing')
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];

  if (runningTask) {
    const pct = Math.round(runningTask.progress * 100);
    return {
      id: `task-${runningTask.id}`,
      mode: 'transfer',
      title: runningTask.title,
      subtitle: runningTask.subtitle || `${pct}% complete`,
      shortText: `${pct}%`,
      accentHex: '#22C55E',
      timerStartMs: 0,
      progress: runningTask.progress,
      deepLinkUrl: runningTask.route ? `masterhrms://${runningTask.route}` : 'masterhrms:///(tabs)/home',
    };
  }

  // 5. Active Break or Clocked-In Shift Chronometer
  const onBreak = Boolean(input.breakState.onBreak && input.breakState.breakStartedAt);
  const checkedIn = Boolean(input.shiftState.checkedIn || onBreak);
  if (checkedIn) {
    const startMs = onBreak
      ? parseIsoMs(input.breakState.breakStartedAt)
      : parseIsoMs(input.shiftState.checkInTime);
    const modeLabel = formatShiftModeLabel(input.shiftState.mode);

    return {
      id: onBreak ? 'active-break' : 'active-shift',
      mode: onBreak ? 'break' : 'timer',
      title: onBreak ? `On ${input.breakState.breakType || 'Break'}` : `On Shift · ${modeLabel}`,
      subtitle: onBreak ? 'Break active · Tap to resume work' : `Clocked in · ${modeLabel}`,
      shortText: onBreak ? 'BREAK' : 'SHIFT',
      accentHex: onBreak ? '#FACC15' : '#22C55E',
      timerStartMs: startMs,
      progress: -1,
      deepLinkUrl: 'masterhrms:///(tabs)/attendance',
    };
  }

  return null;
}

// ── Unified Native Bridge (iOS ActivityKit/WidgetKit + Android Promoted Live Alerts) ──

interface ProgressSegmentPayload {
  length: number;
  color?: string;
}

interface MasterHrmsLiveActivityNativeModule extends TurboModule {
  isSupported?: () => Promise<boolean> | boolean;
  getCapabilities?: () => Promise<{
    supported?: boolean;
    notificationsEnabled?: boolean;
    promotedSupported?: boolean;
    bubblesAllowed?: boolean;
    surfaceName?: string;
  } | null>;
  openNotificationSettings?: (
    target: 'default' | 'promoted' | 'bubbles' | 'channel',
    channelId?: string | null
  ) => Promise<boolean>;
  startOrUpdateActivity?: (
    payload: NativeLiveActivityPayload & {
      segments?: ProgressSegmentPayload[];
      points?: number[];
      actionLabel?: string;
      actionDeepLinkUrl?: string;
    }
  ) => Promise<boolean> | void;
  showExpandedNotification?: (payload: {
    id: string;
    channelId?: string;
    style?: 'big_text' | 'inbox';
    title: string;
    body: string;
    summary?: string;
    lines?: string[];
    deepLinkUrl?: string;
  }) => Promise<boolean>;
  showChatConversationNotification?: (payload: {
    threadId: string;
    senderName: string;
    body: string;
    conversationTitle?: string;
    isGroup?: boolean;
    selfName?: string;
    deepLinkUrl?: string;
  }) => Promise<boolean>;
  endAllActivities?: () => Promise<boolean | void> | void;
}

function getNativeLiveActivityModule(): MasterHrmsLiveActivityNativeModule | null {
  if ((Platform.OS !== 'ios' && Platform.OS !== 'android') || isExpoGo()) {
    return null;
  }
  try {
    const turbo = TurboModuleRegistry.get<MasterHrmsLiveActivityNativeModule>(
      'MasterHrmsLiveActivity'
    );
    if (turbo) return turbo;
  } catch {
    // fallback to legacy NativeModules lookup
  }
  const mod = NativeModules?.MasterHrmsLiveActivity as
    | MasterHrmsLiveActivityNativeModule
    | undefined;
  return mod || null;
}

export async function getPlatformLiveActivityCapabilities(): Promise<NativeLiveCapabilityState> {
  const mod = getNativeLiveActivityModule();
  if (!mod) {
    return {
      checked: true,
      supported: false,
      surfaceName: Platform.OS === 'web' ? 'Web Browser (Not Supported)' : 'Native Build Required',
      notificationsEnabled: false,
    };
  }
  try {
    if (mod.getCapabilities) {
      const caps = await mod.getCapabilities();
      if (caps) {
        return {
          checked: true,
          supported: Boolean(caps.supported),
          surfaceName: String(caps.surfaceName || 'Live Activity'),
          notificationsEnabled: Boolean(caps.notificationsEnabled),
        };
      }
    }
    const supported = mod.isSupported ? Boolean(await mod.isSupported()) : false;
    return {
      checked: true,
      supported,
      surfaceName: supported ? 'System Live Activity' : 'Unavailable',
      notificationsEnabled: supported,
    };
  } catch {
    return {
      checked: true,
      supported: false,
      surfaceName: 'Unavailable',
      notificationsEnabled: false,
    };
  }
}

export async function isNativeLiveActivitySupported(): Promise<boolean> {
  const caps = await getPlatformLiveActivityCapabilities();
  return caps.supported;
}

let lastNativeSignature = '';

export function syncNativeLiveActivity(
  payload: NativeLiveActivityPayload | null,
  isDeviceSupported: boolean
): void {
  if (!isDeviceSupported) return;
  const mod = getNativeLiveActivityModule();
  if (!mod) return;

  if (!payload) {
    if (lastNativeSignature !== 'ended') {
      lastNativeSignature = 'ended';
      try {
        void mod.endAllActivities?.();
      } catch {
        // ignore native teardown failures
      }
    }
    return;
  }

  const signature = [
    payload.id,
    payload.mode,
    payload.title,
    payload.subtitle,
    payload.shortText,
    payload.accentHex,
    payload.timerStartMs,
    payload.progress >= 0 ? Math.round(payload.progress * 20) : -1,
    payload.deepLinkUrl,
  ].join('|');

  if (signature === lastNativeSignature) return;
  lastNativeSignature = signature;

  try {
    if (Platform.OS === 'android' && payload.mode === 'transfer') {
      void mod.startOrUpdateActivity?.({
        ...payload,
        segments: [
          { length: 30, color: payload.accentHex },
          { length: 50, color: payload.accentHex },
          { length: 20, color: payload.accentHex },
        ],
        points: [30, 80],
        actionLabel: 'View',
        actionDeepLinkUrl: payload.deepLinkUrl,
      });
      return;
    }
    void mod.startOrUpdateActivity?.(payload);
  } catch {
    // non-blocking native bridge guard
  }
}

export async function showAndroidExpandedNotification(payload: {
  id: string;
  channelId?: string;
  style?: 'big_text' | 'inbox';
  title: string;
  body: string;
  summary?: string;
  lines?: string[];
  deepLinkUrl?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo()) return false;
  try {
    const mod = getNativeLiveActivityModule();
    if (!mod?.showExpandedNotification) return false;
    return Boolean(await mod.showExpandedNotification(payload));
  } catch {
    return false;
  }
}

export async function showAndroidChatConversationNotification(payload: {
  threadId: string;
  senderName: string;
  body: string;
  conversationTitle?: string;
  isGroup?: boolean;
  selfName?: string;
  deepLinkUrl?: string;
}): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo()) return false;
  try {
    const mod = getNativeLiveActivityModule();
    if (!mod?.showChatConversationNotification) return false;
    return Boolean(await mod.showChatConversationNotification(payload));
  } catch {
    return false;
  }
}

export async function openAndroidLiveUpdateSettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo()) return false;
  try {
    const mod = getNativeLiveActivityModule();
    if (mod?.openNotificationSettings) {
      return Boolean(await mod.openNotificationSettings('promoted', null));
    }
  } catch {
    // ignore
  }
  return false;
}

export async function openAndroidBubbleSettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo()) return false;
  try {
    const mod = getNativeLiveActivityModule();
    if (mod?.openNotificationSettings) {
      return Boolean(await mod.openNotificationSettings('bubbles', null));
    }
  } catch {
    // ignore
  }
  return false;
}

export function endNativeLiveActivities(): void {
  lastNativeSignature = 'ended';
  try {
    void getNativeLiveActivityModule()?.endAllActivities?.();
  } catch {
    // ignore
  }
}
