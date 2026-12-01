import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircle2, RefreshCw } from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

export default function LoadingSyncScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const token = useAppStore((s) => s.token);
  const tenant = useAppStore((s) => s.tenant);

  const [step, setStep] = useState(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const syncWorkspace = async () => {
    setErrorMsg(null);
    if (!isOnline) {
      router.replace('/offline');
      return;
    }
    if (!token) {
      router.replace('/auth/login');
      return;
    }

    setStep(1);
    try {
      await hrmsApi.getDashboard();
      setStep(2);
      setTimeout(() => {
        setStep(3);
        router.replace('/(tabs)/home');
      }, 300);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sync employee workspace.');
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
              Syncing live attendance, leave &amp; workspace apps...
            </AppText>
          </View>
          <RefreshCw size={20} color={theme.brandPrimary} />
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
            onPress={() => router.replace('/auth/login')}
          />
        </View>
      ) : (
        <>
          <AppCard padding={16} style={styles.checkCard}>
            {[
              { label: 'Authenticating employee session', done: step >= 1 },
              { label: 'Fetching live /me/dashboard metrics', done: step >= 2 },
              { label: 'Opening Employee Home', done: step >= 3 },
            ].map((item) => (
              <View key={item.label} style={styles.checkRow}>
                <CheckCircle2
                  size={18}
                  color={item.done ? theme.success : theme.textMuted}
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
                Loading Employee Dashboard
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
  },
  skelCta: {
    height: 36,
    borderRadius: 10,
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
