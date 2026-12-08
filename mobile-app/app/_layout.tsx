import React, { useEffect } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';
import { Stack } from 'expo-router';
import { DarkTheme as NavDarkTheme, DefaultTheme as NavDefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import * as SplashScreen from 'expo-splash-screen';
import NetInfo from '@react-native-community/netinfo';
import { hrmsApi } from '@/services/hrms-api';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

import { useAppStore } from '@/store/app-store';
import { DarkTheme, LightTheme } from '@/theme/tokens';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 2,
      retry: 1,
    },
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PublicSans_400Regular,
    PublicSans_500Medium,
    PublicSans_600SemiBold,
    PublicSans_700Bold,
    PublicSans_800ExtraBold,
  });

  const hydrate = useAppStore((s) => s.hydrate);
  const hydrated = useAppStore((s) => s.hydrated);
  const token = useAppStore((s) => s.token);
  const isOnline = useAppStore((s) => s.isOnline);
  const setOnline = useAppStore((s) => s.setOnline);
  const setMobileBootstrap = useAppStore((s) => s.setMobileBootstrap);
  const clearOfflineQueue = useAppStore((s) => s.clearOfflineQueue);
  const themeMode = useAppStore((s) => s.themeMode);
  const systemScheme = useColorScheme();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!hydrated || !token || !isOnline) return;
    let active = true;
    void hrmsApi
      .getMobileBootstrap()
      .then((manifest) => {
        if (!active) return;
        queryClient.setQueryData(['mobile-bootstrap'], manifest);
        return setMobileBootstrap(manifest);
      })
      .catch(() => {
        // Fail softly when offline or temporarily unreachable so cached mobileBootstrap stays intact.
      });
    return () => {
      active = false;
    };
  }, [hydrated, token, isOnline, setMobileBootstrap]);

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      if (typeof state.isConnected === 'boolean') {
        setOnline(state.isConnected);
        if (state.isConnected) {
          const pending = useAppStore.getState().offlineQueue;
          if (pending.length > 0 && useAppStore.getState().token) {
            void hrmsApi
              .syncOfflinePunchesV2(pending)
              .catch(() => hrmsApi.syncOfflinePunches(pending))
              .then(() => clearOfflineQueue())
              .catch(() => {});
          }
        }
      }
    });
    return () => unsub();
  }, [setOnline, clearOfflineQueue]);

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
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navTheme}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="permissions" />
            <Stack.Screen name="auth/login" />
            <Stack.Screen name="auth/forgot-password" />
            <Stack.Screen name="auth/biometric-unlock" />
            <Stack.Screen name="auth/otp" />
            <Stack.Screen name="loading" />
            <Stack.Screen name="offline" />
            <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
            <Stack.Screen name="apps/chat" />
            <Stack.Screen name="apps/calendar" />
            <Stack.Screen name="apps/tasks" />
            <Stack.Screen name="apps/reminders" />
            <Stack.Screen name="apps/todo" />
            <Stack.Screen name="apps/projects" />
            <Stack.Screen name="apps/sales" />
            <Stack.Screen name="apps/leads" />
            <Stack.Screen name="apps/tickets" />
            <Stack.Screen name="ess/[module]" />
            <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
          </Stack>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
