import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  BiometricCapability,
  clearBiometricCredentials,
  getBiometricCapabilities,
  promptBiometricUnlock,
} from '@/services/biometric';
import { hrmsApi } from '@/services/hrms-api';
import { openAppPermissionSettings } from '@/services/permissions';
import { setSecureItem, STORAGE_KEYS } from '@/services/storage';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function BiometricUnlockScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const token = useAppStore((s) => s.token);
  const refreshToken = useAppStore((s) => s.refreshToken);
  const unlockSession = useAppStore((s) => s.unlockSession);
  const setSession = useAppStore((s) => s.setSession);
  const signOut = useAppStore((s) => s.signOut);

  const [cap, setCap] = useState<BiometricCapability>({
    supported: false,
    enrolled: false,
    deviceAuthAvailable: false,
    hasFaceId: false,
    hasFingerprint: false,
    label: 'Biometrics',
  });
  const [statusError, setStatusError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const didAutoPromptRef = useRef(false);

  const pulse = useSharedValue(1);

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
        void notifyError();
        setStatusError(res.error || 'Biometric verification cancelled.');
        return;
      }

      await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
      const sessionId = useAppStore.getState().sessionId;
      if (refreshToken) {
        try {
          const refreshed = await hrmsApi.refreshAccessToken(refreshToken, sessionId);
          const nextToken = String(refreshed.token || token);
          await setSession({
            token: nextToken,
            refreshToken:
              typeof refreshed.refreshToken === 'string' ? refreshed.refreshToken : refreshToken,
            sessionId:
              typeof refreshed.sessionId === 'string' ? refreshed.sessionId : sessionId || undefined,
            user,
          });
        } catch {
          // Fall back to existing token if refresh endpoint rejects or offline
          unlockSession();
        }
      } else {
        unlockSession();
      }

      void notifySuccess();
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
      if (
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
    pulse.set(
      withRepeat(
        withSequence(
          withTiming(1.06, { duration: 850, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
          withTiming(1, { duration: 850 })
        ),
        -1,
        true
      )
    );
    return () => {
      active = false;
    };
  }, [handleUnlock, pulse, token, user]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  const handleSwitchAccount = async () => {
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
      <View style={styles.top}>
        <AppBadge label={`${tenant.name} · Session Protected`} tone="success" />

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
              <AppSymbol name="shield.checkmark" size={20} color={theme.success}  weight="medium" />
            </View>
          </AppCard>
        ) : null}
      </View>

      <View style={styles.center}>
        <Animated.View
          style={[styles.outerRing, { backgroundColor: theme.bgInfoSoft }, pulseStyle]}
        >
          <View
            style={[
              styles.midRing,
              { backgroundColor: theme.bgBrandSoft, borderColor: theme.accentInfo },
            ]}
          >
            <View style={[styles.core, { backgroundColor: theme.accentInfo }]}>
              {cap.hasFaceId ? (
                <AppSymbol name="faceid" size={40} color={theme.textOnBrand}  weight="medium" />
              ) : (
                <AppSymbol name="touchid" size={40} color={theme.textOnBrand}  weight="medium" />
              )}
            </View>
          </View>
        </Animated.View>

        <View style={styles.copy}>
          <AppText variant="h1" style={styles.centerText}>
            Biometric Quick Unlock
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            Verify with {cap.label} to resume your authenticated session.
          </AppText>
        </View>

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
        <AppButton
          testID="biometric-unlock-btn"
          label={`Unlock with ${cap.label}`}
          variant="primary"
          loading={unlocking}
          disabled={!token || !user}
          onPress={() => void handleUnlock()}
          icon={
            <AppSymbol
              name={cap.hasFaceId ? 'faceid' : 'touchid'}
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
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'space-between',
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
    gap: 20,
  },
  outerRing: {
    width: 196,
    height: 196,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  midRing: {
    width: 148,
    height: 148,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: {
    width: 96,
    height: 96,
    borderRadius: 28,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    gap: 8,
    paddingHorizontal: 12,
  },
  centerText: {
    textAlign: 'center',
  },
  errBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    width: '100%',
  },
  actions: {
    gap: 12,
    paddingBottom: 8,
  },
  switchLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
});
