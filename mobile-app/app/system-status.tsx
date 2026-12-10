import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SystemStatusMode, useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

const CONFIG: Record<
  SystemStatusMode,
  {
    title: string;
    badge: string;
    tone: 'danger' | 'warning' | 'info';
    icon: AppSymbolName;
    heading: string;
    body: string;
    primaryLabel: string;
  }
> = {
  session_expired: {
    title: 'Session Expired',
    badge: 'AUTH 401',
    tone: 'warning',
    icon: 'lock',
    heading: 'Your session has expired',
    body: 'For your account security, please sign in again to refresh your workspace credentials.',
    primaryLabel: 'Sign In Again',
  },
  subscription: {
    title: 'Workspace Inactive',
    badge: 'SUBSCRIPTION',
    tone: 'danger',
    icon: 'exclamationmark.triangle',
    heading: 'Workspace subscription requires attention',
    body: 'Your organization subscription is currently expired or suspended. Contact your Workspace Administrator to renew access.',
    primaryLabel: 'Retry Connection',
  },
  maintenance: {
    title: 'Scheduled Maintenance',
    badge: 'MAINTENANCE',
    tone: 'info',
    icon: 'gear',
    heading: 'Master HRMS is undergoing maintenance',
    body: 'We are applying scheduled updates to keep your workspace fast and secure. Please check back in a few minutes.',
    primaryLabel: 'Try Again',
  },
  super_admin_blocked: {
    title: 'Web Portal Only',
    badge: 'RESTRICTED',
    tone: 'danger',
    icon: 'shield.alert',
    heading: 'Super Admin access is Web-only',
    body: 'Super Admin platform management is restricted to the Master HRMS Web Console. Sign in with an HR or Employee account to use the mobile app.',
    primaryLabel: 'Sign In with Another Account',
  },
  force_update: {
    title: 'Update Required',
    badge: 'APP UPDATE',
    tone: 'info',
    icon: 'arrow.clockwise',
    heading: 'A newer version of Master HRMS is required',
    body: 'Please update the app to the latest release to continue using your organization workspace safely.',
    primaryLabel: 'Open MasterHRMS Web',
  },
};

export default function SystemStatusScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; message?: string }>();
  const storeStatus = useAppStore((s) => s.systemStatus);
  const setSystemStatus = useAppStore((s) => s.setSystemStatus);
  const signOut = useAppStore((s) => s.signOut);
  const token = useAppStore((s) => s.token);
  const [busy, setBusy] = useState(false);

  const rawMode = String(params.mode || storeStatus?.mode || 'session_expired') as SystemStatusMode;
  const mode: SystemStatusMode = rawMode in CONFIG ? rawMode : 'session_expired';
  const cfg = CONFIG[mode];
  const detailMessage = params.message || storeStatus?.message || cfg.body;

  const iconBg =
    cfg.tone === 'danger'
      ? theme.bgDangerSoft
      : cfg.tone === 'warning'
        ? theme.bgWarningSoft
        : theme.bgInfoSoft;
  const iconColor =
    cfg.tone === 'danger'
      ? theme.danger
      : cfg.tone === 'warning'
        ? theme.warning
        : theme.accentInfo;

  const handlePrimary = async () => {
    setBusy(true);
    try {
      if (mode === 'session_expired' || mode === 'super_admin_blocked') {
        setSystemStatus(null);
        await signOut();
        router.replace('/auth/login');
        return;
      }
      if (mode === 'force_update') {
        await Linking.openURL('https://www.masterhrms.com');
        return;
      }
      setSystemStatus(null);
      router.replace(token ? '/loading' : '/auth/login');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: cfg.title, headerBackVisible: false }} />
      <View style={styles.center}>
        <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
          <AppSymbol name={cfg.icon} size={38} color={iconColor} weight="semibold" />
        </View>

        <AppBadge label={cfg.badge} tone={cfg.tone} />

        <View style={styles.copy}>
          <AppText variant="h1" style={styles.centerText}>
            {cfg.heading}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            {detailMessage}
          </AppText>
        </View>

        <AppCard padding={16} style={styles.actionsCard}>
          <AppButton
            label={cfg.primaryLabel}
            variant="primary"
            loading={busy}
            onPress={() => void handlePrimary()}
          />
          {mode === 'super_admin_blocked' ? (
            <AppButton
              label="Open Web Admin Console"
              variant="outline"
              onPress={() => void Linking.openURL('https://www.masterhrms.com')}
            />
          ) : null}
          {mode === 'subscription' || mode === 'maintenance' ? (
            <AppButton
              label="Sign Out"
              variant="soft"
              onPress={async () => {
                setSystemStatus(null);
                await signOut();
                router.replace('/auth/login');
              }}
            />
          ) : null}
        </AppCard>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  iconCircle: {
    width: 84,
    height: 84,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    gap: 8,
    maxWidth: 360,
  },
  centerText: {
    textAlign: 'center',
  },
  actionsCard: {
    width: '100%',
    maxWidth: 380,
    gap: 10,
    marginTop: 8,
  },
});
