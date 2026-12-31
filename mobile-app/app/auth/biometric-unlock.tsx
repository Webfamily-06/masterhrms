import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { RadioCardGroup, type RadioCardOption } from '@/components/ui/radio-card';
import { showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  BiometricCapability,
  clearBiometricCredentials,
  getBiometricCapabilities,
  promptBiometricUnlock,
  saveBiometricCredentials,
} from '@/services/biometric';
import { hrmsApi } from '@/services/hrms-api';
import { openAppPermissionSettings } from '@/services/permissions';
import { setSecureItem, STORAGE_KEYS } from '@/services/storage';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

type BiometricPreference = 'fingerprint' | 'faceid';

export default function BiometricUnlockScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isSetupMode = mode === 'setup';

  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const token = useAppStore((s) => s.token);
  const refreshToken = useAppStore((s) => s.refreshToken);
  const sessionId = useAppStore((s) => s.sessionId);
  const unlockSession = useAppStore((s) => s.unlockSession);
  const setSession = useAppStore((s) => s.setSession);
  const setBiometricEnabled = useAppStore((s) => s.setBiometricEnabled);
  const signOut = useAppStore((s) => s.signOut);

  const [cap, setCap] = useState<BiometricCapability>({
    supported: false,
    enrolled: false,
    deviceAuthAvailable: false,
    hasFaceId: false,
    hasFingerprint: false,
    label: 'Biometrics',
  });
  const [selectedMethod, setSelectedMethod] = useState<BiometricPreference>('fingerprint');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const didAutoPromptRef = useRef(false);

  const methodOptions = useMemo<readonly RadioCardOption<BiometricPreference>[]>(
    () => [
      {
        value: 'fingerprint',
        title: Platform.OS === 'ios' ? 'Touch ID / Fingerprint' : 'Fingerprint',
        subtitle: cap.hasFingerprint
          ? 'Enrolled on this device · Fast one-touch sign-in'
          : 'Uses device fingerprint sensor or fallback passcode',
        icon: 'touchid',
        badgeText: cap.hasFingerprint ? 'Ready' : undefined,
      },
      {
        value: 'faceid',
        title: Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock',
        subtitle: cap.hasFaceId
          ? 'Enrolled on this device · Hands-free verification'
          : 'Uses device face recognition or fallback passcode',
        icon: 'faceid',
        badgeText: cap.hasFaceId ? 'Ready' : undefined,
      },
    ],
    [cap.hasFaceId, cap.hasFingerprint]
  );

  const handleEnableBiometrics = useCallback(async () => {
    setStatusError(null);
    if (!token || !user) {
      setStatusError('Sign in first to enable biometric protection.');
      return;
    }

    setUnlocking(true);
    try {
      const promptTitle =
        selectedMethod === 'faceid'
          ? `Enable ${Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock'} for ${tenant.name}`
          : `Enable Fingerprint for ${tenant.name}`;
      const res = await promptBiometricUnlock(promptTitle);
      if (!res.success) {
        notifyError();
        setStatusError(res.error || 'Biometric verification was cancelled.');
        return;
      }

      await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
      setBiometricEnabled(true);
      if (refreshToken && user.email) {
        await saveBiometricCredentials({
          email: user.email,
          refreshToken,
          sessionId: sessionId || undefined,
          userName: user.fullName,
        });
      }
      notifySuccess();
      showSuccessToast(
        'Biometric login enabled',
        `You can now unlock ${tenant.name} with ${selectedMethod === 'faceid' ? 'Face ID' : 'Fingerprint'}.`
      );
      router.replace('/(tabs)/home');
    } finally {
      setUnlocking(false);
    }
  }, [refreshToken, router, selectedMethod, sessionId, setBiometricEnabled, tenant.name, token, user]);

  const handleUnlock = useCallback(async () => {
    setStatusError(null);
    if (!token || !user) {
      setStatusError('No active session saved on this device. Please sign in with your credentials.');
      return;
    }

    setUnlocking(true);
    try {
      const res = await promptBiometricUnlock(`Unlock ${tenant.name}`);
      if (!res.success) {
        notifyError();
        setStatusError(res.error || 'Biometric verification cancelled.');
        return;
      }

      await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
      const liveSessionId = useAppStore.getState().sessionId;
      if (refreshToken) {
        try {
          const refreshed = await hrmsApi.refreshAccessToken(refreshToken, liveSessionId);
          const nextToken = String(refreshed.token || token);
          await setSession({
            token: nextToken,
            refreshToken:
              typeof refreshed.refreshToken === 'string' ? refreshed.refreshToken : refreshToken,
            sessionId:
              typeof refreshed.sessionId === 'string'
                ? refreshed.sessionId
                : liveSessionId || undefined,
            user,
          });
        } catch {
          unlockSession();
        }
      } else {
        unlockSession();
      }

      notifySuccess();
      router.replace('/loading');
    } finally {
      setUnlocking(false);
    }
  }, [refreshToken, router, setSession, tenant.name, token, unlockSession, user]);

  useEffect(() => {
    let active = true;
    void getBiometricCapabilities().then((nextCap) => {
      if (!active) return;
      setCap(nextCap);
      setSelectedMethod(nextCap.hasFaceId && !nextCap.hasFingerprint ? 'faceid' : 'fingerprint');
      if (
        !isSetupMode &&
        !didAutoPromptRef.current &&
        Platform.OS !== 'web' &&
        token &&
        user &&
        nextCap.deviceAuthAvailable
      ) {
        didAutoPromptRef.current = true;
        void handleUnlock();
      }
    });
    return () => {
      active = false;
    };
  }, [handleUnlock, isSetupMode, token, user]);

  const handleSwitchAccount = async () => {
    const activeToken = token || useAppStore.getState().token;
    if (activeToken) {
      await hrmsApi.logout(activeToken).catch(() => {});
    }
    await clearBiometricCredentials();
    await signOut();
    router.replace('/auth/login');
  };

  const initials = (user?.fullName || 'EM')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <AppBadge
            label={isSetupMode ? `${tenant.name} · Security Setup` : `${tenant.name} · Session Protected`}
            tone="success"
          />

          {user ? (
            <AppCard padding={14} style={styles.userCard}>
              <View style={styles.userRow}>
                <View style={[styles.avatar, { backgroundColor: theme.brandPrimary }]}>
                  <AppText variant="cardTitle" color={theme.textOnBrand}>
                    {initials}
                  </AppText>
                </View>
                <View style={styles.userMeta}>
                  <AppText variant="cardTitle">{user.fullName}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {user.employeeCode || user.email}
                  </AppText>
                </View>
                <AppSymbol name="shield.checkmark" size={20} color={theme.success} weight="medium" />
              </View>
            </AppCard>
          ) : null}
        </View>

        <View style={styles.center}>
          <View style={[styles.outerRing, { backgroundColor: theme.bgInfoSoft }]}>
            <View
              style={[
                styles.midRing,
                { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary },
              ]}
            >
              <View style={[styles.core, { backgroundColor: theme.brandPrimary }]}>
                {selectedMethod === 'faceid' ? (
                  <AppSymbol name="faceid" size={40} color={theme.textOnBrand} weight="medium" />
                ) : (
                  <AppSymbol name="touchid" size={40} color={theme.textOnBrand} weight="medium" />
                )}
              </View>
            </View>
          </View>

          <View style={styles.copy}>
            <AppText variant="h1" style={styles.centerText}>
              {isSetupMode ? 'Enable Biometric Login' : 'Biometric Quick Unlock'}
            </AppText>
            <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
              {isSetupMode
                ? 'Choose your preferred biometric method to secure payslips, bank details, and instant sign-in.'
                : `Verify with ${cap.label} to resume your authenticated session.`}
            </AppText>
          </View>

          {/* Standardized Fingerprint / Face ID Radio Cards (Reference 6.19.05 PM) */}
          <RadioCardGroup
            testID="biometric-method-group"
            options={methodOptions}
            value={selectedMethod}
            onChange={setSelectedMethod}
          />

          {statusError ? (
            <View
              style={[
                styles.errBox,
                { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
              ]}
            >
              <AppText variant="captionSemiBold" color={theme.danger} style={styles.centerText} selectable>
                {statusError}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {isSetupMode ? (
            <>
              <AppButton
                testID="biometric-enable-btn"
                label={`Enable ${selectedMethod === 'faceid' ? (Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock') : 'Fingerprint'}`}
                variant="primary"
                loading={unlocking}
                disabled={!token || !user}
                onPress={() => void handleEnableBiometrics()}
                icon={
                  <AppSymbol
                    name={selectedMethod === 'faceid' ? 'faceid' : 'touchid'}
                    size={18}
                    color={theme.textOnBrand}
                    weight="medium"
                  />
                }
              />
              <AppButton
                testID="biometric-skip-btn"
                label="Maybe Later"
                variant="outline"
                onPress={() => router.replace('/(tabs)/home')}
              />
            </>
          ) : (
            <>
              <AppButton
                testID="biometric-unlock-btn"
                label={`Unlock with ${cap.label}`}
                variant="primary"
                loading={unlocking}
                disabled={!token || !user}
                onPress={() => void handleUnlock()}
                icon={
                  <AppSymbol
                    name={selectedMethod === 'faceid' ? 'faceid' : 'touchid'}
                    size={18}
                    color={theme.textOnBrand}
                    weight="medium"
                  />
                }
              />
              {Platform.OS !== 'web' && !cap.deviceAuthAvailable ? (
                <AppButton
                  label="Open Device Settings"
                  variant="soft"
                  onPress={() => void openAppPermissionSettings()}
                />
              ) : null}
              <AppButton
                label="Sign in with Password"
                variant="outline"
                onPress={() => router.replace('/auth/login')}
              />
              <Pressable onPress={() => void handleSwitchAccount()} style={styles.switchLink}>
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  Switch Account or Workspace
                </AppText>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'space-between',
    gap: 20,
  },
  top: {
    alignItems: 'center',
    gap: 14,
  },
  userCard: {
    width: '100%',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userMeta: {
    flex: 1,
    gap: 2,
  },
  center: {
    alignItems: 'center',
    gap: 18,
  },
  outerRing: {
    width: 168,
    height: 168,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  midRing: {
    width: 128,
    height: 128,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: {
    width: 84,
    height: 84,
    borderRadius: 24,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    gap: 8,
    paddingHorizontal: 8,
  },
  centerText: {
    textAlign: 'center',
  },
  errBox: {
    width: '100%',
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actions: {
    gap: 10,
    width: '100%',
  },
  switchLink: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
