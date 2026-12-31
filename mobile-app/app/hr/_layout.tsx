import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, usePathname, useRouter } from 'expo-router';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { FontFamily } from '@/theme/tokens';
import { evaluateMobileRouteAccess } from '@/utils/navigation-registry';

/**
 * GAP-M033 & P1-RBAC-013: Fail-Closed Mobile `/hr/*` Layout Guard.
 *
 * Synchronously blocks ALL 22+ HR/Payroll administration screens BEFORE child components
 * and their TanStack Query hooks mount:
 * 1. While `!user?.authContextHydrated` -> renders a clean verification gate (zero pre-hydration queries).
 * 2. When `evaluateMobileRouteAccess(pathname, user, mobileBootstrap)` denies access ->
 *    renders an Access Restricted view with a "Go to Home" action instead of mounting child routes.
 */
export default function HrProtectedLayout() {
  const theme = useAppTheme();
  const router = useRouter();
  const pathname = usePathname();
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);

  if (!token || !user?.authContextHydrated) {
    return (
      <View
        style={[styles.centerWrap, { backgroundColor: theme.bgCanvas }]}
        accessibilityRole="progressbar"
        accessibilityLabel="Verifying workspace permissions"
      >
        <ActivityIndicator size="large" color={theme.brandPrimary} />
        <AppText variant="body" color={theme.textSecondary} style={styles.loadingText}>
          Verifying workspace permissions...
        </AppText>
      </View>
    );
  }

  const targetPath = pathname && pathname.startsWith('/hr') ? pathname : '/hr';
  const verdict = evaluateMobileRouteAccess(targetPath, user, mobileBootstrap);

  if (!verdict.allowed) {
    return (
      <View style={[styles.deniedWrap, { backgroundColor: theme.bgCanvas }]}>
        <EmptyState
          illustration="permissions"
          title="Access Restricted"
          message={
            verdict.reason ||
            'Your current role does not grant permission to access this HR or payroll screen.'
          }
        />
        <View style={styles.deniedAction}>
          <AppButton
            label="Go to Home"
            variant="primary"
            onPress={() => router.replace('/(tabs)/home' as Href)}
          />
        </View>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerTransparent: false,
        headerShadowVisible: false,
        headerStyle: {
          backgroundColor: theme.bgCanvas,
        },
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: theme.textPrimary,
        headerTitleStyle: {
          fontFamily: FontFamily.bold,
          color: theme.textPrimary,
        },
        headerLargeTitleStyle: {
          fontFamily: FontFamily.extraBold,
          color: theme.textPrimary,
        },
        contentStyle: {
          backgroundColor: theme.bgCanvas,
        },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'HR Command Hub' }} />
      <Stack.Screen name="timesheets" options={{ title: 'Timesheet Approvals' }} />
      <Stack.Screen name="[module]" options={{ title: 'HR Management' }} />
      <Stack.Screen name="employees/[id]" options={{ title: 'Employee Profile' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  loadingText: {
    fontSize: 16,
    textAlign: 'center',
  },
  deniedWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 20,
  },
  deniedAction: {
    minHeight: 44,
  },
});
