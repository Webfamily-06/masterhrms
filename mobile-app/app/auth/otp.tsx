import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { OtpInput } from '@/components/ui/otp-input';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

export default function OtpScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const mfaPending = useAppStore((s) => s.mfaPending);
  const setSession = useAppStore((s) => s.setSession);

  const [code, setCode] = useState('');
  const [status, setStatus] = useState<'idle' | 'verified' | 'error'>('idle');
  const [shakeKey, setShakeKey] = useState(0);
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(45);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const triggerErrorState = (msg: string) => {
    setStatus('error');
    setErrorMessage(msg);
    setAttemptsLeft((a) => Math.max(0, a - 1));
    setShakeKey((k) => k + 1);
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const triggerSuccessState = () => {
    setStatus('verified');
    setErrorMessage(null);
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const handleVerify = async () => {
    if (!mfaPending?.mfaToken) {
      triggerErrorState('No active 2FA session found. Please sign in again.');
      return;
    }
    if (code.length < 6) {
      triggerErrorState('Please enter all 6 digits of your verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await hrmsApi.verifyOtp(mfaPending.mfaToken, code);
      const token = String(res.token || '');
      if (!token) {
        triggerErrorState('Verification did not issue an access token.');
        return;
      }
      const user = hrmsApi.mapLoginUser(res, mfaPending.email);
      await setSession({
        token,
        refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
        sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
        user,
      });
      triggerSuccessState();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid verification code.';
      triggerErrorState(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || !mfaPending?.mfaToken) return;
    setCode('');
    setStatus('idle');
    setErrorMessage(null);
    setCountdown(45);
    try {
      await hrmsApi.resendOtp(mfaPending.mfaToken);
    } catch (err: unknown) {
      triggerErrorState(err instanceof Error ? err.message : 'Failed to resend code.');
    }
  };

  const handleClearRetry = () => {
    setCode('');
    setStatus('idle');
    setErrorMessage(null);
  };

  if (status === 'verified') {
    return (
      <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Verified' }} />
        <View style={styles.verifiedWrap}>
          <View style={[styles.verifiedOuter, { backgroundColor: theme.bgSuccessSoft }]}>
            <View style={[styles.verifiedInner, { backgroundColor: theme.success }]}>
              <AppSymbol name="checkmark.circle" size={44} color={theme.textOnBrand}  weight="medium" filled />
            </View>
          </View>

          <View style={styles.copy}>
            <AppText variant="display" color={theme.success} style={styles.centerText}>
              OTP Verified!
            </AppText>
            <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
              Identity confirmed. Opening your Master HRMS Employee Dashboard now.
            </AppText>
          </View>

          <OtpInput value={code} onChange={() => {}} status="verified" />

          <AppCard padding={16} style={styles.sessionCard}>
            <AppText variant="cardTitle">Session Authenticated</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              • Portal: Employee Self-Service (/me)
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              • Trusted Device · Biometric unlock ready
            </AppText>
          </AppCard>

          <AppButton
            testID="otp-go-dashboard-btn"
            label="Continue to Dashboard"
            variant="success"
            onPress={() => router.replace('/loading')}
            style={styles.fullWidth}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: status === 'error' ? 'Verification Error' : '2FA Verification',
        }}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.shieldBox,
            {
              backgroundColor: status === 'error' ? theme.bgDangerSoft : theme.bgInfoSoft,
              borderColor: status === 'error' ? theme.danger : theme.accentInfo,
            },
          ]}
        >
          {status === 'error' ? (
            <AppSymbol name="shield.alert" size={32} color={theme.danger}  weight="medium" />
          ) : (
            <AppSymbol name="shield.checkmark" size={32} color={theme.accentInfo}  weight="medium" />
          )}
        </View>

        <View style={styles.copy}>
          <AppText variant="h1" style={styles.centerText}>
            {status === 'error' ? 'Incorrect Verification Code' : 'Enter 6-Digit Code'}
          </AppText>
          <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
            {status === 'error'
              ? 'The 6-digit OTP you entered does not match or has expired. Check your code and try again.'
              : 'Enter the verification code sent to your registered work email to unlock your workspace.'}
          </AppText>
        </View>

        {mfaPending ? (
          <AppBadge
            label={`${mfaPending.maskedEmail} · ${mfaPending.twoFactorMethod}`}
            tone={status === 'error' ? 'danger' : 'info'}
            style={styles.centerSelf}
          />
        ) : null}

        <OtpInput
          testID="otp-code-input"
          value={code}
          onChange={(val) => {
            setCode(val);
            if (status === 'error') {
              setStatus('idle');
              setErrorMessage(null);
            }
          }}
          status={status}
          shakeKey={shakeKey}
        />

        {status === 'error' && errorMessage ? (
          <View
            testID="otp-error-card"
            style={[
              styles.errCard,
              { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
            ]}
          >
            <View style={styles.errHead}>
              <AppSymbol name="exclamationmark.triangle" size={16} color={theme.danger}  weight="medium" />
              <AppText variant="captionSemiBold" color={theme.danger}>
                Invalid OTP · {attemptsLeft} attempt(s) remaining
              </AppText>
            </View>
            <AppText variant="caption" color={theme.textSecondary} selectable>
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        {status === 'error' ? (
          <View style={styles.actionStack}>
            <AppButton
              testID="otp-clear-retry-btn"
              label="Clear & Try Again"
              variant="primary"
              onPress={handleClearRetry}
            />
            <View style={styles.splitRow}>
              <AppButton
                label={countdown > 0 ? `Resend (${countdown}s)` : 'Resend Code'}
                variant="info"
                disabled={countdown > 0}
                onPress={() => void handleResend()}
                style={styles.flex}
              />
              <AppButton
                label="Back to Login"
                variant="outline"
                onPress={() => router.replace('/auth/login')}
                style={styles.flex}
              />
            </View>
          </View>
        ) : (
          <View style={styles.actionStack}>
            <AppButton
              testID="otp-verify-btn"
              label="Verify & Go to Dashboard"
              variant="primary"
              loading={loading}
              onPress={() => void handleVerify()}
            />
            <Pressable onPress={() => void handleResend()} style={styles.resendLink}>
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                {countdown > 0
                  ? `Resend code in 00:${String(countdown).padStart(2, '0')}`
                  : 'Resend New 6-Digit Code'}
              </AppText>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 18,
  },
  shieldBox: {
    width: 72,
    height: 72,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  copy: {
    gap: 8,
    paddingHorizontal: 6,
  },
  centerText: { textAlign: 'center' },
  centerSelf: { alignSelf: 'center' },
  errCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.2,
    gap: 6,
  },
  errHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionStack: {
    gap: 12,
  },
  splitRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flex: { flex: 1 },
  resendLink: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  verifiedWrap: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  verifiedOuter: {
    width: 128,
    height: 128,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedInner: {
    width: 84,
    height: 84,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionCard: {
    width: '100%',
    gap: 6,
  },
  fullWidth: { width: '100%' },
});
