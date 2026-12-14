import { useEffect, useMemo } from 'react';
import { AppState, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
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

/**
 * Headless OS Live Activity / Live Alerts coordinator.
 *
 * - Probes hardware support via native `MasterHrmsLiveActivity` (iOS ActivityKit Dynamic Island
 *   & Android/Realme Promoted Live Alerts).
 * - If the current device/runtime does not support it (Expo Go, Web, unsupported OS, or disabled
 *   in system settings), skips completely with zero visual overlays or polling timers.
 * - Renders nothing inside the React Native view hierarchy (no hardcoded in-app island bar).
 */
export function DynamicIslandHost() {
  const hydrated = useAppStore((s) => s.hydrated);
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const isLocked = useAppStore((s) => s.isLocked);
  const isOnline = useAppStore((s) => s.isOnline);
  const shiftState = useAppStore((s) => s.shiftState);

  const incomingCall = useChatStore((s) => s.incomingCall);
  const activeCall = useChatStore((s) => s.activeCall);
  const activeGroupMeeting = useChatStore((s) => s.activeGroupMeeting);

  const nativeCapabilities = useDynamicIslandStore((s) => s.nativeCapabilities);
  const breakState = useDynamicIslandStore((s) => s.breakState);
  const tasks = useDynamicIslandStore((s) => s.tasks);
  const voiceRecording = useDynamicIslandStore((s) => s.voiceRecording);
  const setNativeCapabilities = useDynamicIslandStore((s) => s.setNativeCapabilities);
  const setBreakState = useDynamicIslandStore((s) => s.setBreakState);

  // Probe real device capability on mount & whenever returning to foreground (e.g. after Settings change)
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

  const deviceSupported = nativeCapabilities.checked && nativeCapabilities.supported;
  const canRun = Boolean(
    deviceSupported && hydrated && token && user && !isLocked && !isSuperAdminUser(user)
  );

  // Sync real break state ONLY when OS Live Activity is genuinely supported & session active
  const breakQuery = useQuery({
    queryKey: ['me-break-state'],
    queryFn: () => hrmsApi.getBreakState(),
    enabled: Boolean(canRun && isOnline && shiftState.checkedIn),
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
    if (!canRun) {
      endNativeLiveActivities();
    }
  }, [canRun]);

  const payload = useMemo(
    () =>
      deviceSupported
        ? resolveNativeLiveActivityPayload({
            isAuthenticated: Boolean(token && user && !isSuperAdminUser(user)),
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
      token,
      user,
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

  return null;
}
