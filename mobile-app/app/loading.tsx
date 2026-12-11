import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/services/api';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { isHrUser } from '@/utils/roles';
import { runCommonBootstrap } from '@/common-flows/bootstrap/bootstrap-orchestrator';

export default function LoadingSyncScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const token = useAppStore((s) => s.token);
  const tenant = useAppStore((s) => s.tenant);
  const setSystemStatus = useAppStore((s) => s.setSystemStatus);
  const signOut = useAppStore((s) => s.signOut);

  const [step, setStep] = useState(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const syncWorkspace = async () => {
    setErrorMsg(null);
    setStep(1);

    const outcome = await runCommonBootstrap();
    if (outcome.status === 'offline') {
      router.replace('/offline');
      return;
    }
    if (outcome.status === 'unauthenticated') {
      router.replace('/auth/login');
      return;
    }
    if (outcome.status === 'blocked') {
      setSystemStatus({
        mode: outcome.mode as any,
        message: outcome.message,
        storeUrl: outcome.version?.policy?.storeUrl,
        latestVersion: outcome.version?.policy?.latestVersion,
        releaseNotes: outcome.version?.policy?.releaseNotes,
      });
      router.replace(`/system-status?mode=${encodeURIComponent(outcome.mode)}` as Href);
      return;
    }
    if (outcome.status === 'error') {
      if (outcome.mode === 'tenant_invalid') {
        setSystemStatus({ mode: 'tenant_invalid', message: outcome.message });
        router.replace('/system-status?mode=tenant_invalid' as Href);
        return;
      }
      setErrorMsg(outcome.message);
      return;
    }

    setStep(2);
    try {
      const latestUser = useAppStore.getState().user;
      if (isHrUser(latestUser)) {
        await hrmsApi.getHrDashboard().catch(() => {});
      } else {
        await hrmsApi.getDashboard().catch(() => {});
      }

      setStep(3);
      if (outcome.version.decision === 'version_deprecated') {
        setSystemStatus({
          mode: 'version_deprecated',
          message: outcome.version.message,
          storeUrl: outcome.version.policy?.storeUrl,
          latestVersion: outcome.version.policy?.latestVersion,
          releaseNotes: outcome.version.policy?.releaseNotes,
        });
        router.replace('/system-status?mode=version_deprecated' as Href);
        return;
      }
      setTimeout(() => {
        router.replace('/(tabs)/home');
      }, 160);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        setErrorMsg('Your session expired. Please sign in again.');
        return;
      }
      setStep(3);
      router.replace('/(tabs)/home');
    }
  };

  useEffect(() => {
    void syncWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, token]);

  const progressPct = step === 1 ? 38 : step === 2 ? 78 : 100;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <AppCard padding={16}>
        <View style={styles.headerRow}>
          <BrandLogo size={42} />
          <View style={styles.headerText}>
            <AppText variant="cardTitle">Preparing {tenant.name}</AppText>
            <AppText variant="caption" color={theme.accentInfo}>
              Syncing permissions, modules &amp; workspace data...
            </AppText>
          </View>
          <AppSymbol name="arrow.clockwise" size={20} color={theme.brandPrimary} weight="medium" />
        </View>
      </AppCard>

      {errorMsg ? (
        <View style={styles.errWrap}>
          <ErrorState message={errorMsg} onRetry={() => void syncWorkspace()} />
          <AppButton
            label="Open Offline Mode"
            variant="outline"
            onPress={() => router.replace('/offline')}
          />
          <AppButton
            label="Back to Sign In"
            variant="soft"
            onPress={async () => {
              await signOut();
              router.replace('/auth/login');
            }}
          />
        </View>
      ) : (
        <>
          <AppCard padding={16} style={styles.checkCard}>
            {[
              { label: 'Verifying session & role permissions', done: step >= 1 },
              { label: 'Syncing tenant modules & entitlements', done: step >= 2 },
              { label: 'Opening your workspace', done: step >= 3 },
            ].map((item) => (
              <View key={item.label} style={styles.checkRow}>
                <AppSymbol
                  name="checkmark.circle"
                  size={18}
                  color={item.done ? theme.success : theme.textMuted}
                  weight="medium"
                  filled
                />
                <AppText
                  variant="captionSemiBold"
                  color={item.done ? theme.textPrimary : theme.textSecondary}
                >
                  {item.label}
                </AppText>
              </View>
            ))}
          </AppCard>

          <AppCard padding={18} style={styles.skelCard}>
            <View style={[styles.skelBar, { width: 150, backgroundColor: theme.bgSurfaceAlt }]} />
            <View style={styles.skelRow}>
              <View style={[styles.skelCircle, { backgroundColor: theme.bgSurfaceAlt }]} />
              <View style={styles.skelCol}>
                <View style={[styles.skelBar, { width: 170, backgroundColor: theme.bgSurfaceAlt }]} />
                <View style={[styles.skelBar, { width: 115, backgroundColor: theme.bgSurfaceAlt }]} />
                <View style={[styles.skelCta, { backgroundColor: theme.bgBrandSoft }]} />
              </View>
            </View>
          </AppCard>

          <View style={styles.progressSection}>
            <View style={styles.progressHead}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Loading Master HRMS Workspace
              </AppText>
              <AppText variant="captionSemiBold" color={theme.brandPrimary} tabular>
                {progressPct}%
              </AppText>
            </View>
            <View style={[styles.track, { backgroundColor: theme.bgSurfaceAlt }]}>
              <View
                style={[
                  styles.fill,
                  { width: `${progressPct}%`, backgroundColor: theme.brandPrimary },
                ]}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  errWrap: {
    gap: 12,
  },
  checkCard: {
    gap: 10,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  skelCard: {
    gap: 14,
  },
  skelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  skelCircle: {
    width: 72,
    height: 72,
    borderRadius: Radius.full,
  },
  skelCol: {
    flex: 1,
    gap: 8,
  },
  skelBar: {
    height: 14,
    borderRadius: 7,
    borderCurve: 'continuous',
  },
  skelCta: {
    height: 36,
    borderRadius: 10,
    borderCurve: 'continuous',
    width: '100%',
  },
  progressSection: {
    marginTop: 'auto',
    gap: 8,
    paddingBottom: 12,
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  track: {
    height: 8,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    borderRadius: Radius.full,
  },
});
