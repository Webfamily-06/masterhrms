import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { IOS26_MOTION } from '@/components/ui/motion-primitives';
import { hrmsApi } from '@/services/hrms-api';
import {
  endNativeLiveActivities,
  getPlatformLiveActivityCapabilities,
  resolveNativeLiveActivityPayload,
  syncNativeLiveActivity,
} from '@/services/live-activities';
import { useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { useDynamicIslandStore } from '@/store/dynamic-island-store';
import { CallSurfaceTokens, concentricRadius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { isSuperAdminUser } from '@/utils/roles';

function readBoolField(obj: Record<string, unknown>, ...keys: string[]): boolean {
  for (const key of keys) {
    if (typeof obj[key] === 'boolean') return Boolean(obj[key]);
  }
  return false;
}

function readStrField(obj: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

function readNumField(obj: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const val = Number(obj[key]);
    if (Number.isFinite(val)) return val;
  }
  return 0;
}

interface LiveCapsuleViewModel {
  key: string;
  taskId?: string;
  icon: AppSymbolName;
  accent: string;
  phase: string;
  detail: string;
  etaLabel: string;
  progress: number;
  route: string;
}

const STALE_RUNNING_TASK_TIMEOUT_MS = 90_000;

function formatElapsedCompact(iso?: string | null): string {
  if (!iso) return 'Live';
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return 'Live';
  const mins = Math.max(0, Math.floor((Date.now() - start) / 60_000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function computeShiftProgress(iso?: string | null): number {
  if (!iso) return 0.12;
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return 0.12;
  const elapsedHours = Math.max(0, (Date.now() - start) / 3_600_000);
  return Math.max(0.08, Math.min(1, elapsedHours / 8));
}

/**
 * Unified OS Live Activity & Non-Blocking Dynamic Island Capsule Coordinator:
 * - Syncs with native iOS ActivityKit Dynamic Island & Android Promoted Live Alerts whenever supported.
 * - On runtimes without OS ActivityKit (Expo Go / Web / standard Android), renders a compact,
 *   non-blocking Dynamic Island Live Activity pill inside the top safe area ONLY when an active
 *   live activity is running (active shift / break / call / queued offline sync / background task),
 *   keeping the main workspace 100% interactive underneath.
 */
export function DynamicIslandHost() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const hydrated = useAppStore((s) => s.hydrated);
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const isLocked = useAppStore((s) => s.isLocked);
  const isOnline = useAppStore((s) => s.isOnline);
  const shiftState = useAppStore((s) => s.shiftState);
  const offlineQueueCount = useAppStore((s) => s.offlineQueue.length);

  const incomingCall = useChatStore((s) => s.incomingCall);
  const activeCall = useChatStore((s) => s.activeCall);
  const activeGroupMeeting = useChatStore((s) => s.activeGroupMeeting);

  const nativeCapabilities = useDynamicIslandStore((s) => s.nativeCapabilities);
  const breakState = useDynamicIslandStore((s) => s.breakState);
  const tasks = useDynamicIslandStore((s) => s.tasks);
  const voiceRecording = useDynamicIslandStore((s) => s.voiceRecording);
  const setNativeCapabilities = useDynamicIslandStore((s) => s.setNativeCapabilities);
  const setBreakState = useDynamicIslandStore((s) => s.setBreakState);
  const removeTask = useDynamicIslandStore((s) => s.removeTask);

  const [expanded, setExpanded] = useState(false);
  const [dismissedCapsuleKey, setDismissedCapsuleKey] = useState<string | null>(null);
  const [tickMinute, setTickMinute] = useState(0);
  const expandProgress = useSharedValue(0);

  // GAP-M023: Stale-task watchdog auto-dismisses stuck running/processing pills after 90s without updates
  useEffect(() => {
    const runningTasks = Object.values(tasks).filter(
      (t) => t.status === 'running' || t.status === 'processing'
    );
    if (runningTasks.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      const latestTasks = useDynamicIslandStore.getState().tasks;
      for (const task of Object.values(latestTasks)) {
        if (
          (task.status === 'running' || task.status === 'processing') &&
          now - task.updatedAt >= STALE_RUNNING_TASK_TIMEOUT_MS
        ) {
          removeTask(task.id);
        }
      }
    }, 10_000);
    return () => clearInterval(timer);
  }, [tasks, removeTask]);

  useEffect(() => {
    let active = true;
    const refreshCaps = () => {
      void getPlatformLiveActivityCapabilities().then((caps) => {
        if (active) setNativeCapabilities(caps);
      });
    };
    refreshCaps();

    if (Platform.OS === 'web') {
      return () => {
        active = false;
      };
    }

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshCaps();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [setNativeCapabilities]);

  const isAuthenticated = Boolean(hydrated && token && user && !isLocked && !isSuperAdminUser(user));
  const deviceSupported = nativeCapabilities.checked && nativeCapabilities.supported;
  const canRunNative = Boolean(deviceSupported && isAuthenticated);

  const breakQuery = useQuery({
    queryKey: ['me-break-state'],
    queryFn: () => hrmsApi.getBreakState(),
    enabled: Boolean(isAuthenticated && isOnline && shiftState.checkedIn),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });

  useEffect(() => {
    const data = breakQuery.data;
    if (!data || typeof data !== 'object') return;
    const raw = data as Record<string, unknown>;
    const breakStartedAt = readStrField(raw, 'breakStartedAt', 'startedAt');
    const onBreak = Boolean(breakStartedAt) || readBoolField(raw, 'onBreak', 'isOnBreak');
    setBreakState({
      onBreak,
      breakId: readStrField(raw, 'breakId', 'id'),
      breakType: readStrField(raw, 'breakType', 'type') || 'Break',
      breakStartedAt,
      totalBreakSeconds: readNumField(raw, 'totalBreakSeconds', 'breakSeconds'),
    });
  }, [breakQuery.data, setBreakState]);

  useEffect(() => {
    if (!canRunNative) {
      endNativeLiveActivities();
    }
  }, [canRunNative]);

  const payload = useMemo(
    () =>
      deviceSupported
        ? resolveNativeLiveActivityPayload({
            isAuthenticated,
            isLocked,
            shiftState,
            breakState,
            incomingCall,
            activeCall,
            activeGroupMeeting,
            voiceRecording,
            tasks,
          })
        : null,
    [
      deviceSupported,
      isAuthenticated,
      isLocked,
      shiftState,
      breakState,
      incomingCall,
      activeCall,
      activeGroupMeeting,
      voiceRecording,
      tasks,
    ]
  );

  useEffect(() => {
    syncNativeLiveActivity(payload, deviceSupported);
  }, [payload, deviceSupported]);

  // Refresh live elapsed timer once per minute while a shift or break is active
  useEffect(() => {
    if (!isAuthenticated || (!shiftState.checkedIn && !breakState.onBreak)) return;
    const id = setInterval(() => setTickMinute((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, [isAuthenticated, shiftState.checkedIn, breakState.onBreak]);

  const liveCapsule = useMemo<LiveCapsuleViewModel | null>(() => {
    // Void tickMinute read to trigger periodic elapsed updates cleanly
    void tickMinute;
    if (!isAuthenticated || deviceSupported) return null;

    if (activeCall || activeGroupMeeting) {
      const callLabel =
        (activeGroupMeeting
          ? readStrField(activeGroupMeeting as unknown as Record<string, unknown>, 'title', 'conversationName', 'roomName')
          : null) ||
        (activeCall
          ? readStrField(activeCall as unknown as Record<string, unknown>, 'peerName', 'remoteUserName', 'callerName')
          : null) ||
        'Connected';
      return {
        key: `call:${activeGroupMeeting ? 'group' : 'direct'}:${callLabel}`,
        icon: 'video',
        accent: '#34D399',
        phase: activeGroupMeeting ? 'Meeting Live' : 'Call Active',
        detail: callLabel,
        etaLabel: 'LIVE',
        progress: 1,
        route: '/chat',
      };
    }
    const activeTask = Object.values(tasks).find(
      (t) => t.status === 'running' || t.status === 'processing'
    );
    if (activeTask) {
      const pct = Math.max(0.08, Math.min(1, Number(activeTask.progress ?? 0.5)));
      return {
        key: `task:${activeTask.id}`,
        taskId: activeTask.id,
        icon: 'arrow.clockwise',
        accent: '#60A5FA',
        phase: activeTask.title || 'Syncing',
        detail: activeTask.subtitle || 'In progress',
        etaLabel: `${Math.round(pct * 100)}%`,
        progress: pct,
        route: '/(tabs)/home',
      };
    }
    if (breakState.onBreak) {
      return {
        key: `break:${breakState.breakId || breakState.breakStartedAt || 'active'}`,
        icon: 'clock',
        accent: '#FBBF24',
        phase: breakState.breakType || 'On Break',
        detail: 'Shift paused · Tap to resume',
        etaLabel: formatElapsedCompact(breakState.breakStartedAt),
        progress: 0.5,
        route: '/(tabs)/attendance',
      };
    }
    if (offlineQueueCount > 0) {
      return {
        key: `offline:${offlineQueueCount}`,
        icon: 'icloud.slash',
        accent: '#FBBF24',
        phase: isOnline ? 'Syncing Punches' : 'Offline Buffer',
        detail: `${offlineQueueCount} queued punch(es) protected`,
        etaLabel: `${offlineQueueCount} Q`,
        progress: isOnline ? 0.72 : 0.35,
        route: '/offline',
      };
    }
    if (shiftState.checkedIn) {
      return {
        key: `shift:${shiftState.checkInTime || 'active'}`,
        icon: 'checkmark.circle',
        accent: '#34D399',
        phase: 'On Duty',
        detail: 'Active shift · Tap for attendance',
        etaLabel: formatElapsedCompact(shiftState.checkInTime),
        progress: computeShiftProgress(shiftState.checkInTime),
        route: '/(tabs)/attendance',
      };
    }
    return null;
  }, [
    tickMinute,
    isAuthenticated,
    deviceSupported,
    activeCall,
    activeGroupMeeting,
    tasks,
    breakState,
    offlineQueueCount,
    isOnline,
    shiftState,
  ]);

  useEffect(() => {
    const target = expanded ? 1 : 0;
    if (reducedMotion) {
      expandProgress.set(withTiming(target, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    expandProgress.set(withSpring(target, IOS26_MOTION.pillSpring));
  }, [expanded, expandProgress, reducedMotion]);

  const capsuleStyle = useAnimatedStyle(() => {
    const p = expandProgress.get();
    return {
      borderRadius: 22 + p * 6,
      transform: [{ scale: 1 + p * 0.015 }],
    };
  });

  const handleDismissCapsule = useCallback(() => {
    if (!liveCapsule) return;
    void impactLight();
    setExpanded(false);
    setDismissedCapsuleKey(liveCapsule.key);
    if (liveCapsule.taskId) {
      removeTask(liveCapsule.taskId);
    }
  }, [liveCapsule, removeTask]);

  // GAP-M023: Swipe-up gesture dismisses the floating pill cleanly
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dy) > 10 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_evt, gesture) => {
          if (gesture.dy < -24 || gesture.vy < -0.45) {
            handleDismissCapsule();
          }
        },
      }),
    [handleDismissCapsule]
  );

  // Reset dismissal when a distinct live capsule event starts
  useEffect(() => {
    if (liveCapsule && dismissedCapsuleKey && liveCapsule.key !== dismissedCapsuleKey) {
      setDismissedCapsuleKey(null);
    }
  }, [liveCapsule, dismissedCapsuleKey]);

  if (!liveCapsule || dismissedCapsuleKey === liveCapsule.key) return null;

  // On Web (insets.top === 0), anchor cleanly above bottom tabs so it NEVER collides with screen header titles.
  // On native iOS/Android, anchor safely below status bar / notch.
  const isWeb = Platform.OS === 'web';
  const positionStyle = isWeb
    ? { bottom: 84 }
    : { top: Math.max(insets.top, 8) + 4 };

  return (
    <View pointerEvents="box-none" style={[styles.host, positionStyle]}>
      <Animated.View
        {...panResponder.panHandlers}
        style={[styles.islandShell, capsuleStyle]}
      >
        <View style={styles.topRowWrap}>
          <Pressable
            testID="dynamic-island-live-capsule"
            accessibilityRole="button"
            accessibilityLabel={`${liveCapsule.phase}, ${liveCapsule.etaLabel}. ${expanded ? 'Tap to collapse' : 'Tap for live details'}`}
            onPress={() => {
              void impactLight();
              setExpanded((v) => !v);
            }}
            style={styles.compactRow}
          >
            <View style={[styles.dotBadge, { backgroundColor: liveCapsule.accent }]}>
              <AppSymbol name={liveCapsule.icon} size={12} color="#0E0F13" weight="bold" />
            </View>
            <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
              {liveCapsule.phase}
            </AppText>
            <View style={styles.progressTrackMini}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(liveCapsule.progress * 100)}%`,
                    backgroundColor: liveCapsule.accent,
                  },
                ]}
              />
            </View>
            <AppText
              variant="micro"
              color={liveCapsule.accent}
              tabular
              numberOfLines={1}
            >
              {liveCapsule.etaLabel}
            </AppText>
          </Pressable>
          <Pressable
            testID="dynamic-island-close-btn"
            accessibilityRole="button"
            accessibilityLabel={`Dismiss ${liveCapsule.phase} pill`}
            onPress={handleDismissCapsule}
            style={styles.closeBtn}
          >
            <AppSymbol name="xmark" size={12} color={CallSurfaceTokens.onDarkMuted} weight="bold" />
          </Pressable>
        </View>

        {expanded ? (
          <View style={styles.expandedBody}>
            <AppText
              variant="caption"
              color={CallSurfaceTokens.onDarkMuted}
              numberOfLines={1}
              style={styles.flex}
            >
              {liveCapsule.detail}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${liveCapsule.phase}`}
              onPress={() => {
                void impactLight();
                setExpanded(false);
                router.push(liveCapsule.route as never);
              }}
              style={[styles.openPill, { backgroundColor: liveCapsule.accent }]}
            >
              <AppText variant="micro" color="#0E0F13">
                Open
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 65,
    alignItems: 'center',
  },
  islandShell: {
    backgroundColor: '#111318',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 320,
    minHeight: 44,
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 8,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    flexShrink: 1,
  },
  topRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
  },
  dotBadge: {
    width: 22,
    height: 22,
    borderRadius: concentricRadius(22, 10),
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrackMini: {
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  expandedBody: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  openPill: {
    minHeight: 44,
    minWidth: 56,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
