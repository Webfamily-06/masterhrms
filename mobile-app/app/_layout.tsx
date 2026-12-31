import React, { useEffect, useRef } from 'react';
import { AppState, Appearance, Platform, StyleSheet, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Href, Stack, usePathname, useRouter, type ErrorBoundaryProps } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompassOtterErrorView } from '@/components/ui/compass-otter-error-view';
import { evaluateMobileRouteAccess } from '@/utils/navigation-registry';
import { resolveAuthorizedMobileDeepLink } from '@/utils/notification-deep-link';
import { DarkTheme as NavDarkTheme, DefaultTheme as NavDefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import * as SplashScreen from 'expo-splash-screen';
import NetInfo from '@react-native-community/netinfo';
import {
  registerPermissionVersionChangeHandler,
  registerSystemInterceptHandler,
  resetObservedPermissionVersion,
} from '@/services/api';
import { hrmsApi } from '@/services/hrms-api';
import { appQueryClient } from '@/services/query-client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  PublicSans_400Regular,
  PublicSans_500Medium,
  PublicSans_600SemiBold,
  PublicSans_700Bold,
  PublicSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/public-sans';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { GlobalCallOverlay } from '@/components/calling/global-call-overlay';
import { ChatRealtimeProvider } from '@/components/chat/chat-realtime-provider';
import { DynamicIslandHost } from '@/components/dynamic-island/DynamicIslandHost';
import { PeekGestureOverlay } from '@/components/navigation/peek-gesture-overlay';
import { FloatingStatusDock } from '@/components/ui/floating-status-dock';
import { PlatformBroadcastListener } from '@/components/notifications/platform-broadcast-listener';
import { usePeekGestureStore } from '@/store/peek-gesture-store';
import { useSpatialSheetStore } from '@/store/spatial-sheet-store';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { endNativeLiveActivities } from '@/services/live-activities';
import { registerSignOutCleanup, useAppStore } from '@/store/app-store';
import { useChatStore } from '@/store/chat-store';
import { useDynamicIslandStore } from '@/store/dynamic-island-store';
import { DarkTheme, FontFamily, LightTheme } from '@/theme/tokens';
import { resolveCalendarDeepLink } from '@/utils/calendar';
import { reconcileOfflinePunchSyncWithCurrentQueue } from '@/utils/offline-punch-queue';
import { canAccessHrModule, hasAnyPermission, isWorkspaceAdmin } from '@/utils/permissions';
import { isHrUser, isSuperAdminUser } from '@/utils/roles';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaView style={styles.errorSafe} edges={['top', 'bottom']}>
      <CompassOtterErrorView
        code="500"
        badge="APP ERROR"
        headline="Uh-oh! Something went off course"
        subcopy={
          error?.message
            ? `We caught an unexpected error: ${error.message}`
            : 'An unexpected error interrupted this screen. Tap below to steer back safely.'
        }
        primaryLabel="Try Again"
        onPrimaryPress={() => {
          void retry();
        }}
      />
    </SafeAreaView>
  );
}

SplashScreen.preventAutoHideAsync().catch(() => {});

registerSignOutCleanup(() => {
  resetObservedPermissionVersion();
  useChatStore.getState().resetChatState();
  useDynamicIslandStore.getState().resetDynamicIslandState();
  usePeekGestureStore.getState().resetPeekState();
  endNativeLiveActivities();
  void AsyncStorage.multiRemove([
    '@masterhrms:paydesk_recent_searches_v1',
    '@masterhrms:paydesk_recently_visited_v1',
  ]).catch(() => {});
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PublicSans_400Regular,
    PublicSans_500Medium,
    PublicSans_600SemiBold,
    PublicSans_700Bold,
    PublicSans_800ExtraBold,
  });

  const router = useRouter();
  const pathname = usePathname();
  const hydrate = useAppStore((s) => s.hydrate);
  const hydrated = useAppStore((s) => s.hydrated);
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const isOnline = useAppStore((s) => s.isOnline);
  const setOnline = useAppStore((s) => s.setOnline);
  const setMobileBootstrap = useAppStore((s) => s.setMobileBootstrap);
  const mergeAuthMe = useAppStore((s) => s.mergeAuthMe);
  const setSystemStatus = useAppStore((s) => s.setSystemStatus);
  const systemStatus = useAppStore((s) => s.systemStatus);
  const setOfflineQueue = useAppStore((s) => s.setOfflineQueue);
  const offlineSyncInFlightRef = useRef(false);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const isLocked = useAppStore((s) => s.isLocked);
  const pendingDeepLink = useAppStore((s) => s.pendingDeepLink);
  const setPendingDeepLink = useAppStore((s) => s.setPendingDeepLink);
  const themeMode = useAppStore((s) => s.themeMode);
  const systemScheme = useColorScheme();
  const backgroundedAtRef = useRef<number | null>(null);
  const spatialRecess = useSpatialSheetStore((s) => s.recessProgress);
  const reducedMotion = useReducedMotion();
  const recessSv = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      recessSv.set(withTiming(spatialRecess, { duration: 140 }));
    } else {
      recessSv.set(withSpring(spatialRecess, { damping: 25, stiffness: 360, mass: 1 }));
    }
  }, [recessSv, reducedMotion, spatialRecess]);

  const spatialParentStyle = useAnimatedStyle(() => {
    const p = recessSv.get();
    if (p <= 0.001) return { flex: 1 };
    return {
      flex: 1,
      borderRadius: interpolate(p, [0, 1], [0, 26]),
      overflow: 'hidden',
      transform: [
        { scale: interpolate(p, [0, 1], [1, 0.945]) },
        { translateY: interpolate(p, [0, 1], [0, 6]) },
      ],
    };
  });

  // Centralized Deep-Link & Route Authentication / RBAC / Add-on Enforcement
  useEffect(() => {
    if (!hydrated || !pathname) return;
    const isProtectedPrefix =
      pathname.startsWith('/hr') ||
      pathname.startsWith('/ess') ||
      pathname.startsWith('/apps') ||
      pathname.startsWith('/sheets') ||
      pathname.startsWith('/chat') ||
      pathname.startsWith('/talento') ||
      pathname.startsWith('/home') ||
      pathname.startsWith('/workspace') ||
      pathname.startsWith('/one-on-ones') ||
      pathname.startsWith('/learning-plans') ||
      pathname.startsWith('/alumni') ||
      pathname.startsWith('/(tabs)');

    if (!isProtectedPrefix) return;

    // Pre-login Workspace Settings sheet must remain accessible from /auth/login
    if (pathname === '/sheets/workspace-config') return;

    if (!token) {
      // GAP-M042: Preserve ALL authenticated route prefixes in pendingDeepLink so cold-start taps never get dropped
      if (pathname !== '/(tabs)/home' && pathname !== '/home') {
        setPendingDeepLink(pathname);
      }
      router.replace('/auth/login');
      return;
    }

    if (!user?.authContextHydrated) return;

    const cleanPath = String(pathname || '').split('?')[0].replace(/\/+$/, '') || '/';
    let routeAllowed = true;

    if (
      cleanPath.startsWith('/hr') ||
      cleanPath.startsWith('/ess') ||
      cleanPath.startsWith('/apps')
    ) {
      routeAllowed = evaluateMobileRouteAccess(cleanPath, user, mobileBootstrap).allowed;
    } else if (
      cleanPath === '/sheets/company-setup' ||
      cleanPath === '/sheets/add-employee' ||
      cleanPath === '/sheets/bank-top-up' ||
      cleanPath === '/sheets/hr-announcement' ||
      cleanPath === '/talento/attendance-status'
    ) {
      const baseVerdict = evaluateMobileRouteAccess(cleanPath, user, mobileBootstrap);
      if (!baseVerdict.allowed || isSuperAdminUser(user)) {
        routeAllowed = false;
      } else if (cleanPath === '/sheets/company-setup') {
        routeAllowed =
          isWorkspaceAdmin(user) ||
          canAccessHrModule(user, 'payroll') ||
          hasAnyPermission(user, ['company.manage', 'hrm.settings.manage']);
      } else if (cleanPath === '/sheets/add-employee') {
        routeAllowed =
          canAccessHrModule(user, 'employees') &&
          hasAnyPermission(user, [
            'hrm.employees.create',
            'hrm.employees.edit',
            'hrm.employees.manage',
            'hrm.manage',
          ]);
      } else if (cleanPath === '/sheets/bank-top-up') {
        routeAllowed =
          canAccessHrModule(user, 'payroll') &&
          hasAnyPermission(user, [
            'hrm.payroll.manage',
            'hrm.payroll.approve',
            'hrm.payroll.run',
            'hrm.manage',
          ]);
      } else if (cleanPath === '/sheets/hr-announcement') {
        routeAllowed = isHrUser(user) && canAccessHrModule(user, 'organization');
      } else if (cleanPath === '/talento/attendance-status') {
        routeAllowed = isHrUser(user) && canAccessHrModule(user, 'attendance');
      }
    }

    if (!routeAllowed) {
      router.replace('/(tabs)/home');
    }
  }, [hydrated, token, user, mobileBootstrap, pathname, router, setPendingDeepLink]);

  // Replay cold-start / logged-out deep links safely after login + authContextHydrated resolve
  useEffect(() => {
    if (!hydrated || !token || !user?.authContextHydrated || isLocked || !pendingDeepLink) return;
    const targetRaw = pendingDeepLink;
    setPendingDeepLink(null);
    const verdict = resolveAuthorizedMobileDeepLink(
      targetRaw,
      user.tenantId,
      user,
      activeWorkspaceMode,
      mobileBootstrap
    );
    router.push(verdict.route as Href);
  }, [
    hydrated,
    token,
    user,
    isLocked,
    pendingDeepLink,
    activeWorkspaceMode,
    mobileBootstrap,
    setPendingDeepLink,
    router,
  ]);

  useEffect(() => {
    void hydrate();
    void usePeekGestureStore.getState().hydratePeekState();
  }, [hydrate]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }
      if (nextState === 'active' && backgroundedAtRef.current !== null) {
        const awayMs = Date.now() - backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        const st = useAppStore.getState();
        if (awayMs >= 30_000 && st.biometricEnabled && st.token && st.user && !st.isLocked) {
          st.lockSession();
          router.replace('/auth/biometric-unlock');
        }
      }
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    registerSystemInterceptHandler((payload) => {
      const state = useAppStore.getState();
      // Never show "Session Expired" if the user already intentionally signed out
      if (payload.mode === 'session_expired' && !state.token) return;
      if (state.systemStatus?.mode === payload.mode) return;
      setSystemStatus(payload);
      if (payload.mode === 'session_expired' || payload.mode === 'super_admin_blocked') {
        void state.signOut();
      }
      router.replace(`/system-status?mode=${payload.mode}` as Href);
    });
    registerPermissionVersionChangeHandler(() => {
      const state = useAppStore.getState();
      if (!state.token || !state.isOnline) return;
      void Promise.allSettled([hrmsApi.getAuthMe(), hrmsApi.getMobileBootstrap()]).then(
        ([meRes, bootRes]) => {
          if (meRes.status === 'fulfilled') {
            void state.mergeAuthMe(meRes.value);
          }
          if (bootRes.status === 'fulfilled') {
            appQueryClient.setQueryData(['mobile-bootstrap'], bootRes.value);
            void state.setMobileBootstrap(bootRes.value);
          }
        }
      );
    });
    return () => {
      registerSystemInterceptHandler(null);
      registerPermissionVersionChangeHandler(null);
    };
  }, [router, setSystemStatus]);

  useEffect(() => {
    if (hydrated && systemStatus?.mode === 'super_admin_blocked') {
      router.replace('/system-status?mode=super_admin_blocked' as Href);
    }
  }, [hydrated, systemStatus?.mode, router]);

  useEffect(() => {
    if (!hydrated || !token || !isOnline) return;
    let active = true;
    void Promise.allSettled([hrmsApi.getAuthMe(), hrmsApi.getMobileBootstrap()]).then(
      ([meRes, bootRes]) => {
        if (!active) return;
        if (meRes.status === 'fulfilled') {
          void mergeAuthMe(meRes.value);
        }
        if (bootRes.status === 'fulfilled') {
          appQueryClient.setQueryData(['mobile-bootstrap'], bootRes.value);
          void setMobileBootstrap(bootRes.value);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [hydrated, token, isOnline, mergeAuthMe, setMobileBootstrap]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      if (typeof state.isConnected === 'boolean') {
        setOnline(state.isConnected);
        if (state.isConnected) {
          const snapshot = useAppStore.getState();
          const pendingSnapshot = snapshot.offlineQueue;
          if (pendingSnapshot.length > 0 && snapshot.token && !offlineSyncInFlightRef.current) {
            offlineSyncInFlightRef.current = true;
            void (async () => {
              try {
                const v2Result = await hrmsApi.syncOfflinePunchesV2(pendingSnapshot);
                const latestQueue = useAppStore.getState().offlineQueue;
                const reconciled = reconcileOfflinePunchSyncWithCurrentQueue(
                  latestQueue,
                  pendingSnapshot,
                  v2Result
                );
                await setOfflineQueue(reconciled.remainingQueue);
                await Promise.all([
                  appQueryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
                  appQueryClient.invalidateQueries({ queryKey: ['me-attendance-status'] }),
                  appQueryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
                ]);
              } catch {
                // Keep queued punches intact for the next reconnect / manual sync retry
              } finally {
                offlineSyncInFlightRef.current = false;
              }
            })();
          }
        }
      }
    });
    return () => unsub();
  }, [setOnline, setOfflineQueue]);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      try {
        Appearance.setColorScheme(themeMode === 'system' ? 'auto' : themeMode);
      } catch {
        // ignore on runtimes that do not support runtime colorScheme override
      }
    }
  }, [themeMode]);

  useEffect(() => {
    if ((fontsLoaded || fontError) && hydrated) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError, hydrated]);

  if ((!fontsLoaded && !fontError && Platform.OS !== 'web') || !hydrated) {
    return null;
  }

  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
  const palette = isDark ? DarkTheme : LightTheme;

  const navTheme = {
    ...(isDark ? NavDarkTheme : NavDefaultTheme),
    colors: {
      ...(isDark ? NavDarkTheme.colors : NavDefaultTheme.colors),
      primary: palette.brandPrimary,
      background: palette.bgCanvas,
      card: palette.bgSurface,
      text: palette.textPrimary,
      border: palette.border,
      notification: palette.brandPrimary,
    },
  };

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={appQueryClient}>
        <ThemeProvider value={navTheme}>
          <ChatRealtimeProvider>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Animated.View style={[styles.spatialStage, spatialParentStyle]}>
          <Stack
            screenOptions={{
              headerTransparent: false,
              headerShadowVisible: false,
              headerStyle: {
                backgroundColor: palette.bgCanvas,
              },
              headerBackButtonDisplayMode: 'minimal',
              headerTintColor: palette.textPrimary,
              headerTitleStyle: {
                fontFamily: FontFamily.bold,
                color: palette.textPrimary,
              },
              headerLargeTitleStyle: {
                fontFamily: FontFamily.extraBold,
                color: palette.textPrimary,
              },
              contentStyle: {
                backgroundColor: palette.bgCanvas,
              },
            }}
          >
            <Stack.Screen name="index">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="onboarding">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="permissions">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="auth/login">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="auth/forgot-password">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="auth/biometric-unlock">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="auth/otp">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="loading">
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="offline" options={{ title: 'Offline Workspace' }} />
            <Stack.Screen name="system-status" options={{ title: 'Workspace Status', headerBackVisible: false }} />
            <Stack.Screen name="(tabs)" options={{ animation: 'none' }}>
              <Stack.Header hidden />
            </Stack.Screen>
            <Stack.Screen name="one-on-ones" options={{ title: '1:1 Coaching Notes' }} />
            <Stack.Screen name="learning-plans" options={{ title: 'Learning Plans & Quizzes' }} />
            <Stack.Screen name="alumni" options={{ title: 'Alumni Archive' }} />
            <Stack.Screen name="apps/chat" options={{ title: 'Team Chat' }} />
            <Stack.Screen name="apps/mail" options={{ title: 'Mail' }} />
            <Stack.Screen name="chat/index" options={{ title: 'Chat' }} />
            <Stack.Screen name="chat/[threadId]" options={{ title: 'Conversation' }} />
            <Stack.Screen name="chat/info/[threadId]" options={{ title: 'Info' }} />
            <Stack.Screen
              name="chat/attachment-viewer"
              options={{
                title: 'Attachment',
                presentation: 'fullScreenModal',
                contentStyle: { backgroundColor: DarkTheme.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/media-preview"
              options={{
                title: 'Preview & Send',
                presentation: 'fullScreenModal',
                contentStyle: { backgroundColor: DarkTheme.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/new-chat"
              options={{
                title: 'New Conversation',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.7, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/create-group"
              options={{
                title: 'Create Group',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.75, 0.98],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/forward"
              options={{
                title: 'Forward Message',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.68, 0.94],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/power-tools"
              options={{
                title: 'Chat Tools',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.72, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/preferences"
              options={{
                title: 'Chat Preferences',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.68, 0.94],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/location-picker"
              options={{
                title: 'Share Location',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.72, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="chat/pre-call"
              options={{
                title: 'Call Setup',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.78, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen name="apps/calendar" options={{ title: 'Calendar & Meetings' }} />
            <Stack.Screen name="apps/tasks" options={{ title: 'Tasks' }} />
            <Stack.Screen name="apps/reminders" options={{ title: 'My Reminders' }} />
            <Stack.Screen name="apps/todo" options={{ title: 'Personal To-Do' }} />
            <Stack.Screen name="apps/projects" options={{ title: 'Projects Portfolio' }} />
            <Stack.Screen name="apps/projects/[id]" options={{ title: 'Project Workspace' }} />
            <Stack.Screen name="apps/sales" options={{ title: 'Field Sales & Orders' }} />
            <Stack.Screen name="apps/leads" options={{ title: 'CRM Leads Pipeline' }} />
            <Stack.Screen name="apps/tickets" options={{ title: 'Support Tickets' }} />
            <Stack.Screen name="apps/ticket-detail" options={{ title: 'Ticket Thread' }} />
            <Stack.Screen name="ess/[module]" options={{ title: 'Employee Service' }} />
            <Stack.Screen name="hr" options={{ headerShown: false }} />
            <Stack.Screen name="talento/attendance-status" options={{ title: 'Attendance Status' }} />
            <Stack.Screen name="talento/[section]" options={{ title: 'Workspace Settings' }} />
            <Stack.Screen
              name="sheets/hr-announcement"
              options={{
                title: 'Broadcast Announcement',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.68, 0.94],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/qr-badge"
              options={{
                title: 'Employee Badge',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.55, 0.85],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/workspace-config"
              options={{
                title: 'Organization Workspace',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.65, 0.92],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/create-lead"
              options={{
                title: 'Add CRM Lead',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.75, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/create-task"
              options={{
                title: 'New Project Task',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.78, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/create-project"
              options={{
                title: 'Project Details',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.82, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/task-detail"
              options={{
                title: 'Task Details',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.85, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/create-order"
              options={{
                title: 'Quick Field Order',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.8, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/create-ticket"
              options={{
                title: 'New Support Ticket',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.72, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/calendar-event-form"
              options={{
                title: 'Schedule Event',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.85, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/calendar-event-detail"
              options={{
                title: 'Event Details',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.68, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
            <Stack.Screen
              name="sheets/company-setup"
              options={{
                title: 'Company Setup',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.85, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/add-employee"
              options={{
                title: 'Add Employee',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.85, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/bank-top-up"
              options={{
                title: 'Fund Payroll Account',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.85, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/apply-leave"
              options={{
                title: 'Apply for Leave',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.76, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/submit-claim"
              options={{
                title: 'Submit Expense Claim',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.8, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/submit-regularization"
              options={{
                title: 'Attendance Request',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.78, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/profile-change-request"
              options={{
                title: 'Profile Change Request',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.74, 0.98],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/change-password"
              options={{
                title: 'Change Password',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.74, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/two-factor-auth"
              options={{
                title: 'Two-Factor Authentication',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.8, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/active-sessions"
              options={{
                title: 'Active Devices & Sessions',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.76, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/my-profile"
              options={{
                title: 'My Profile & Bank',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.8, 1.0],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/date-picker"
              options={{
                title: 'Select Date',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.68, 0.92],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/time-picker"
              options={{
                title: 'Select Time',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.74, 0.96],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/approval-confirm"
              options={{
                title: 'Confirm Decision',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: false,
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.76, 0.94],
                sheetGrabberVisible: true,
                sheetCornerRadius: 32,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/application-status"
              options={{
                title: 'Application Status',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: false,
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.68, 0.88],
                sheetGrabberVisible: true,
                sheetCornerRadius: 32,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/confirm-action"
              options={{
                title: 'Confirm Action',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: Platform.OS === 'ios',
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.5, 0.75],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/broadcast-popup"
              options={{
                title: 'Platform Announcement',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: false,
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.68, 0.92],
                sheetGrabberVisible: true,
                sheetCornerRadius: 30,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="sheets/bug-report"
              options={{
                title: 'Report a Bug',
                presentation: Platform.OS === 'ios' ? 'formSheet' : 'transparentModal',
                headerShown: false,
                animation: Platform.OS === 'ios' ? 'default' : 'fade',
                sheetAllowedDetents: [0.78, 0.95],
                sheetGrabberVisible: true,
                sheetCornerRadius: 30,
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
            <Stack.Screen
              name="book/[tenantId]/[slug]"
              options={{
                title: 'Book Appointment',
              }}
            />
            <Stack.Screen
              name="paywall"
              options={{
                headerShown: false,
                presentation: 'modal',
              }}
            />
            <Stack.Screen
              name="modal"
              options={{
                title: 'Workspace Info',
                presentation: 'formSheet',
                sheetAllowedDetents: [0.4, 0.7],
                sheetGrabberVisible: true,
                sheetCornerRadius: 28,
                contentStyle: { backgroundColor: Platform.OS === 'ios' ? 'transparent' : palette.bgCanvas },
              }}
            />
          </Stack>
          </Animated.View>
          <GlobalCallOverlay />
          <DynamicIslandHost />
          <PeekGestureOverlay />
          <FloatingStatusDock />
          <PlatformBroadcastListener />
          </ChatRealtimeProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  spatialStage: { flex: 1, borderCurve: 'continuous' },
  errorSafe: { flex: 1, backgroundColor: '#F0C968' },
});
