import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/state-view';
import type { MobileEmptyIllustrationName } from '@/components/empty-states/illustrations-data';
import { useAppTheme } from '@/hooks/use-app-theme';
import { openAppPermissionSettings } from '@/services/permissions';
import { SystemStatusMode, useAppStore } from '@/store/app-store';
import { checkVersionPolicy, openPlatformStore } from '@/common-flows/version/version-controller';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface ModeConfig {
  title: string;
  badge: string;
  tone: 'danger' | 'warning' | 'info';
  illustration: MobileEmptyIllustrationName;
  heading: string;
  body: string;
  primaryLabel: string;
}

const CONFIG: Record<SystemStatusMode, ModeConfig> = {
  session_expired: {
    title: 'Session Expired',
    badge: 'AUTH 401',
    tone: 'warning',
    illustration: 'sessions',
    heading: 'Your session has expired',
    body: 'For your account security, please sign in again to refresh your workspace credentials.',
    primaryLabel: 'Sign In Again',
  },
  subscription: {
    title: 'Workspace Inactive',
    badge: 'SUBSCRIPTION',
    tone: 'danger',
    illustration: 'budgets',
    heading: 'Workspace subscription requires attention',
    body: 'Your organization subscription is currently expired or suspended. Contact your Workspace Administrator to renew access.',
    primaryLabel: 'Retry Status Check',
  },
  maintenance: {
    title: 'Scheduled Maintenance',
    badge: 'MAINTENANCE',
    tone: 'info',
    illustration: 'connections',
    heading: 'Master HRMS is undergoing maintenance',
    body: 'We are applying scheduled updates to keep your workspace fast and secure. Please check back in a few minutes.',
    primaryLabel: 'Try Again',
  },
  super_admin_blocked: {
    title: 'Web Portal Only',
    badge: 'RESTRICTED',
    tone: 'danger',
    illustration: 'permissions',
    heading: 'Super Admin access is Web-only',
    body: 'Super Admin platform management is restricted to the Master HRMS Web Console. Sign in with an HR or Employee account to use the mobile app.',
    primaryLabel: 'Sign In with Another Account',
  },
  force_update: {
    title: 'Update Required',
    badge: 'FORCE UPDATE',
    tone: 'warning',
    illustration: 'versions',
    heading: 'A required update is available',
    body: 'Please update Master HRMS to the latest version to continue accessing your organization workspace safely.',
    primaryLabel: 'Update Now',
  },
  minimum_version_block: {
    title: 'Unsupported Version',
    badge: 'MIN VERSION',
    tone: 'danger',
    illustration: 'versions',
    heading: 'This app version is no longer supported',
    body: 'Your installed Master HRMS release is below the minimum required version. Update from the store to continue.',
    primaryLabel: 'Open App Store',
  },
  version_deprecated: {
    title: 'Version Deprecated',
    badge: 'DEPRECATED',
    tone: 'warning',
    illustration: 'versions',
    heading: 'This version will soon be retired',
    body: 'We recommend updating now so you do not lose access to attendance, payroll, and team chat.',
    primaryLabel: 'Update App',
  },
  store_unavailable: {
    title: 'Store Unavailable',
    badge: 'STORE ERROR',
    tone: 'warning',
    illustration: 'connections',
    heading: 'Unable to open App Store',
    body: 'We could not open Google Play or the Apple App Store on this device. Retry opening the store or download the latest release from your organization portal.',
    primaryLabel: 'Retry Store Redirect',
  },
  config_failure: {
    title: 'Configuration Unavailable',
    badge: 'BOOTSTRAP',
    tone: 'warning',
    illustration: 'connections',
    heading: 'Could not load workspace configuration',
    body: 'A temporary network or server issue interrupted startup. Retry initializing or continue in Offline Mode for attendance.',
    primaryLabel: 'Retry Bootstrap',
  },
  tenant_invalid: {
    title: 'Workspace Unavailable',
    badge: 'TENANT',
    tone: 'danger',
    illustration: 'departments',
    heading: 'Workspace context could not be verified',
    body: 'Your organization workspace is inactive or no longer associated with this session. Please sign in again or contact HR.',
    primaryLabel: 'Sign In Again',
  },
  role_missing: {
    title: 'Role Not Assigned',
    badge: 'RBAC',
    tone: 'warning',
    illustration: 'permissions',
    heading: 'No workspace role assigned yet',
    body: 'Your account does not have an active Employee or HR role in this workspace. Ask your HR Administrator to assign your access.',
    primaryLabel: 'Refresh Permissions',
  },
  access_denied: {
    title: 'Access Denied',
    badge: 'HTTP 403',
    tone: 'danger',
    illustration: 'permissions',
    heading: 'You do not have access to this module',
    body: 'This screen requires permissions that are not enabled for your current workspace role.',
    primaryLabel: 'Return to Workspace',
  },
  rate_limited: {
    title: 'Too Many Requests',
    badge: 'HTTP 429',
    tone: 'warning',
    illustration: 'alerts',
    heading: 'Slow down for a moment',
    body: 'Too many requests were sent from this device. Wait a few seconds and try again.',
    primaryLabel: 'Try Again',
  },
  permission_denied: {
    title: 'Permission Required',
    badge: 'DEVICE ACCESS',
    tone: 'warning',
    illustration: 'permissions',
    heading: 'Device permission is turned off',
    body: 'Open your device settings to enable the required permission and resume your workflow.',
    primaryLabel: 'Open Device Settings',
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
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [activeModeOverride, setActiveModeOverride] = useState<SystemStatusMode | null>(null);

  const rawMode = String(activeModeOverride || params.mode || storeStatus?.mode || 'session_expired') as SystemStatusMode;
  const mode: SystemStatusMode = rawMode in CONFIG ? rawMode : 'session_expired';
  const cfg = CONFIG[mode];
  const detailMessage = inlineNotice || params.message || storeStatus?.message || cfg.body;

  const isUpdateMode =
    mode === 'force_update' ||
    mode === 'minimum_version_block' ||
    mode === 'version_deprecated' ||
    mode === 'store_unavailable';

  const handlePrimary = async () => {
    setBusy(true);
    setInlineNotice(null);
    try {
      if (mode === 'session_expired' || mode === 'super_admin_blocked' || mode === 'tenant_invalid') {
        setSystemStatus(null);
        await signOut();
        router.replace('/auth/login');
        return;
      }
      if (mode === 'permission_denied') {
        const opened = await openAppPermissionSettings();
        if (!opened) {
          setInlineNotice('Please open your browser or device Settings manually to re-enable this permission.');
        }
        return;
      }
      if (mode === 'access_denied') {
        setSystemStatus(null);
        router.replace('/(tabs)/home');
        return;
      }
      if (isUpdateMode) {
        const evalRes = await checkVersionPolicy();
        const storeRes = await openPlatformStore(evalRes.policy);
        if (!storeRes.opened && storeRes.storeUnavailable) {
          void notifyError();
          setActiveModeOverride('store_unavailable');
          setInlineNotice(storeRes.reason || 'App Store is currently unavailable on this device.');
        } else if (storeRes.opened) {
          void notifySuccess();
        } else if (storeRes.reason) {
          setInlineNotice(storeRes.reason);
        }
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
      <Stack.Screen options={{ title: cfg.title, headerBackVisible: mode === 'version_deprecated' || mode === 'access_denied' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.center}
      >
        <AppBadge label={cfg.badge} tone={cfg.tone} />

        <EmptyState
          illustration={cfg.illustration}
          title={cfg.heading}
          message={detailMessage}
          compact
        />

        {storeStatus?.releaseNotes && storeStatus.releaseNotes.length > 0 && isUpdateMode ? (
          <AppCard padding={14} style={styles.notesCard}>
            <AppText variant="captionSemiBold" color={theme.textPrimary}>
              What&apos;s New {storeStatus.latestVersion ? `(v${storeStatus.latestVersion})` : ''}
            </AppText>
            {storeStatus.releaseNotes.slice(0, 4).map((note, idx) => (
              <AppText key={idx} variant="caption" color={theme.textSecondary}>
                • {note}
              </AppText>
            ))}
          </AppCard>
        ) : null}

        <AppCard padding={16} style={styles.actionsCard}>
          <AppButton
            label={cfg.primaryLabel}
            variant="primary"
            loading={busy}
            onPress={() => void handlePrimary()}
          />

          {mode === 'version_deprecated' ? (
            <AppButton
              label="Continue for Now"
              variant="outline"
              onPress={() => {
                setSystemStatus(null);
                router.replace(token ? '/(tabs)/home' : '/auth/login');
              }}
            />
          ) : null}

          {mode === 'config_failure' || mode === 'maintenance' ? (
            <AppButton
              label="Open Offline Mode"
              variant="outline"
              onPress={() => router.replace('/offline')}
            />
          ) : null}

          {mode === 'super_admin_blocked' ? (
            <AppButton
              label="Open Web Admin Console"
              variant="outline"
              onPress={() => void Linking.openURL('https://www.masterhrms.com')}
            />
          ) : null}

          {token && mode !== 'super_admin_blocked' && mode !== 'session_expired' ? (
            <AppButton
              label="Report a Bug"
              variant="soft"
              onPress={() => router.push('/sheets/bug-report' as Href)}
            />
          ) : null}

          {mode === 'subscription' || mode === 'maintenance' || mode === 'role_missing' ? (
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 28,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
  },
  notesCard: {
    width: '100%',
    maxWidth: 380,
    gap: 6,
  },
  actionsCard: {
    width: '100%',
    maxWidth: 380,
    gap: 10,
    marginTop: 4,
  },
});
