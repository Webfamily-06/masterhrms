import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Href, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CompassOtterStage } from '@/components/ui/compass-otter-error-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { openAppPermissionSettings } from '@/services/permissions';
import { SystemStatusMode, useAppStore } from '@/store/app-store';
import { checkVersionPolicy, openPlatformStore } from '@/common-flows/version/version-controller';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface ModeConfig {
  code: string;
  title: string;
  badge: string;
  tone: 'danger' | 'warning' | 'info';
  heading: string;
  body: string;
  primaryLabel: string;
}

const CONFIG: Record<SystemStatusMode, ModeConfig> = {
  session_expired: {
    code: '401',
    title: 'Session Expired',
    badge: 'AUTH 401',
    tone: 'warning',
    heading: 'Your session drifted away',
    body: 'For your account security, please sign in again to refresh your workspace credentials.',
    primaryLabel: 'Sign In Again',
  },
  subscription: {
    code: '402',
    title: 'Workspace Inactive',
    badge: 'SUBSCRIPTION',
    tone: 'danger',
    heading: 'Workspace subscription requires attention',
    body: 'Your organization subscription is currently expired or suspended. Contact your Workspace Administrator to renew access.',
    primaryLabel: 'Retry Status Check',
  },
  maintenance: {
    code: '503',
    title: 'Scheduled Maintenance',
    badge: 'MAINTENANCE',
    tone: 'info',
    heading: 'Tuning the compass — back shortly',
    body: 'We are applying scheduled updates to keep your workspace fast and secure. Please check back in a few minutes.',
    primaryLabel: 'Try Again',
  },
  super_admin_blocked: {
    code: '403',
    title: 'Web Portal Only',
    badge: 'RESTRICTED',
    tone: 'danger',
    heading: 'Super Admin access is Web-only',
    body: 'Super Admin platform management is restricted to the Master HRMS Web Console. Sign in with an HR or Employee account to use the mobile app.',
    primaryLabel: 'Sign In with Another Account',
  },
  force_update: {
    code: '426',
    title: 'Update Required',
    badge: 'FORCE UPDATE',
    tone: 'warning',
    heading: 'A required update is available',
    body: 'Please update Master HRMS to the latest version to continue accessing your organization workspace safely.',
    primaryLabel: 'Update Now',
  },
  minimum_version_block: {
    code: '426',
    title: 'Unsupported Version',
    badge: 'MIN VERSION',
    tone: 'danger',
    heading: 'This app version is no longer supported',
    body: 'Your installed Master HRMS release is below the minimum required version. Update from the store to continue.',
    primaryLabel: 'Open App Store',
  },
  version_deprecated: {
    code: '426',
    title: 'Version Deprecated',
    badge: 'DEPRECATED',
    tone: 'warning',
    heading: 'This version will soon be retired',
    body: 'We recommend updating now so you do not lose access to attendance, payroll, and team chat.',
    primaryLabel: 'Update App',
  },
  store_unavailable: {
    code: '503',
    title: 'Store Unavailable',
    badge: 'STORE ERROR',
    tone: 'warning',
    heading: 'Unable to open App Store',
    body: 'We could not open Google Play or the Apple App Store on this device. Retry opening the store or download the latest release from your organization portal.',
    primaryLabel: 'Retry Store Redirect',
  },
  config_failure: {
    code: '500',
    title: 'Configuration Unavailable',
    badge: 'BOOTSTRAP',
    tone: 'warning',
    heading: 'Could not load workspace configuration',
    body: 'A temporary network or server issue interrupted startup. Retry initializing or continue in Offline Mode for attendance.',
    primaryLabel: 'Retry Bootstrap',
  },
  tenant_invalid: {
    code: '404',
    title: 'Workspace Unavailable',
    badge: 'TENANT',
    tone: 'danger',
    heading: 'Workspace context could not be verified',
    body: 'Your organization workspace is inactive or no longer associated with this session. Please sign in again or contact HR.',
    primaryLabel: 'Sign In Again',
  },
  role_missing: {
    code: '403',
    title: 'Role Not Assigned',
    badge: 'RBAC',
    tone: 'warning',
    heading: 'No workspace role assigned yet',
    body: 'Your account does not have an active Employee or HR role in this workspace. Ask your HR Administrator to assign your access.',
    primaryLabel: 'Refresh Permissions',
  },
  access_denied: {
    code: '403',
    title: 'Access Denied',
    badge: 'HTTP 403',
    tone: 'danger',
    heading: 'You do not have access to this module',
    body: 'This screen requires permissions that are not enabled for your current workspace role.',
    primaryLabel: 'Return to Workspace',
  },
  rate_limited: {
    code: '429',
    title: 'Too Many Requests',
    badge: 'HTTP 429',
    tone: 'warning',
    heading: 'Slow down for a moment',
    body: 'Too many requests were sent from this device. Wait a few seconds and try again.',
    primaryLabel: 'Try Again',
  },
  permission_denied: {
    code: '403',
    title: 'Permission Required',
    badge: 'DEVICE ACCESS',
    tone: 'warning',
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

        <View style={styles.otterHeroCard}>
          <CompassOtterStage code={cfg.code} height={224} />
          <View style={styles.otterCopy}>
            <AppText variant="h3" style={styles.centerText}>
              {cfg.heading}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary} style={styles.centerText} selectable>
              {detailMessage}
            </AppText>
          </View>
        </View>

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
  otterHeroCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: '#EAD5A6',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  otterCopy: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    gap: 6,
  },
  centerText: {
    textAlign: 'center',
    color: '#19140D',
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
