import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedMobileOtp, type MobileOtpVerifyResult } from '@/components/otp-verification';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { saveBiometricCredentials } from '@/services/biometric';
import { useAppStore } from '@/store/app-store';
import { Radius, Spacing } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isSuperAdminUser } from '@/utils/roles';

export default function OtpScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mfaPending = useAppStore((s) => s.mfaPending);
  const setMfaPending = useAppStore((s) => s.setMfaPending);
  const setSession = useAppStore((s) => s.setSession);

  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigatedRef = useRef(false);
  const [backupMode, setBackupMode] = useState(false);
  const [backupCode, setBackupCode] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [devVerifyBusy, setDevVerifyBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const destination =
    mfaPending?.maskedEmail || mfaPending?.email || 'your registered email';
  const isTotp = mfaPending?.twoFactorMethod === 'TOTP';

  const proceedToWorkspace = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (navTimerRef.current) {
      clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
    router.replace('/loading');
  }, [router]);

  const handleBack = () => {
    void impactLight();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/login');
    }
  };

  const handleVerify = async (code: string): Promise<MobileOtpVerifyResult> => {
    setResendNotice(null);
    try {
      if (!mfaPending?.mfaToken) {
        return {
          ok: false,
          error: 'No active 2FA session found. Please sign in again.',
        };
      }
      const res = await hrmsApi.verifyOtp(mfaPending.mfaToken, code);
      const token = String(res.token || '');
      if (!token) {
        return {
          ok: false,
          error: 'Verification did not issue an access token.',
        };
      }
      const user = hrmsApi.mapLoginUser(res, mfaPending.email);
      if (isSuperAdminUser(user)) {
        return {
          ok: false,
          error:
            'Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.',
        };
      }
      await setSession({
        token,
        refreshToken:
          typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
        sessionId:
          typeof res.sessionId === 'string' ? res.sessionId : undefined,
        user,
      });
      if (useAppStore.getState().biometricEnabled && typeof res.refreshToken === 'string' && res.refreshToken) {
        void saveBiometricCredentials({
          email: mfaPending.email,
          refreshToken: res.refreshToken,
          sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
          userName: user.fullName,
        });
      }
      // Let the shield checkmark and green verified pill complete, then route cleanly
      navTimerRef.current = setTimeout(() => {
        proceedToWorkspace();
      }, 1600);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Verification failed. Please try again.',
      };
    }
  };

  const handleResend = async () => {
    setResendNotice(null);
    if (!mfaPending?.mfaToken) {
      void notifyError();
      setResendNotice({
        tone: 'error',
        text: 'No active 2FA session found. Please sign in again.',
      });
      return;
    }
    if (isTotp) {
      setResendNotice({
        tone: 'error',
        text: 'Authenticator app codes refresh automatically every 30 seconds.',
      });
      return;
    }
    try {
      const resendRes = await hrmsApi.resendOtp(mfaPending.mfaToken);
      if (
        typeof __DEV__ !== 'undefined' &&
        __DEV__ &&
        typeof resendRes?.devOtp === 'string' &&
        resendRes.devOtp.trim()
      ) {
        setMfaPending({ ...mfaPending, devOtp: resendRes.devOtp.trim() });
      }
      void notifySuccess();
      setResendNotice({
        tone: 'success',
        text: `A fresh 6-digit code was sent to ${destination}.`,
      });
    } catch (err: unknown) {
      void notifyError();
      setResendNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to resend verification code right now.',
      });
    }
  };

  const devOtpCode =
    typeof __DEV__ !== 'undefined' && __DEV__ && !isTotp && mfaPending?.devOtp
      ? mfaPending.devOtp
      : null;

  const handleUseDevOtp = async () => {
    if (!devOtpCode || devVerifyBusy) return;
    setDevVerifyBusy(true);
    try {
      const res = await handleVerify(devOtpCode);
      const verified = typeof res === 'object' && res !== null ? res.ok : Boolean(res);
      if (verified) {
        void notifySuccess();
        proceedToWorkspace();
      } else {
        const errText = typeof res === 'object' && res !== null ? res.error : undefined;
        void notifyError();
        setResendNotice({
          tone: 'error',
          text: errText || 'Verification failed. Please try again.',
        });
      }
    } finally {
      setDevVerifyBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID="otp-back"
          onPress={handleBack}
          style={({ pressed }) => [
            styles.backBtn,
            {
              backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
              borderColor: theme.border,
            },
          ]}
        >
          <AppSymbol name="arrow.left" size={18} color={theme.textPrimary} weight="semibold" />
        </Pressable>

        <View
          style={[
            styles.securityPill,
            { backgroundColor: theme.bgInfoSoft, borderColor: theme.borderSubtle },
          ]}
        >
          <AppSymbol name="shield.checkmark" size={13} color={theme.accentInfo} weight="semibold" />
          <AppText variant="micro" color={theme.accentInfo}>
            {isTotp ? 'AUTHENTICATOR 2FA' : '2-STEP VERIFICATION'}
          </AppText>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 20) + 24 },
        ]}
      >
        <View style={styles.contentWrap}>
          {devOtpCode && !backupMode ? (
            <View
              testID="otp-dev-banner"
              style={[
                styles.devOtpBanner,
                { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo },
              ]}
            >
              <View style={styles.devOtpTextWrap}>
                <AppText variant="micro" color={theme.accentInfo}>
                  LOCAL DEV OTP
                </AppText>
                <AppText variant="h2" color={theme.textPrimary} style={styles.devOtpCode}>
                  {devOtpCode}
                </AppText>
              </View>
              <AppButton
                label={devVerifyBusy ? 'Verifying…' : 'Verify Now'}
                variant="primary"
                loading={devVerifyBusy}
                disabled={devVerifyBusy}
                onPress={() => void handleUseDevOtp()}
              />
            </View>
          ) : null}

          {!backupMode ? (
            <AnimatedMobileOtp
              testID="otp-verification-card"
              title="Two-step verification"
              subtitle={
                isTotp
                  ? `Enter the 6-digit code from your authenticator app for ${destination}.`
                  : `Enter the 6-digit verification code sent to ${destination}.`
              }
              verifiedTitle="Identity verified"
              verifiedSubtitle="Identity confirmed. Opening your workspace."
              submitLabel="Verify identity"
              continueLabel="Open workspace"
              showShield
              showSubmitButton
              showResend={!isTotp}
              initialResendSeconds={45}
              autoFocus
              onVerify={handleVerify}
              onResend={handleResend}
              onContinue={proceedToWorkspace}
            />
          ) : (
            <View
              style={[
                styles.backupCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <AppText variant="h2">Enter Backup Recovery Code</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Enter one of your single-use 8-character backup codes for {destination}.
              </AppText>
              <TextInput
                value={backupCode}
                onChangeText={(txt) => setBackupCode(txt.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))}
                placeholder="ABCD-1234"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                style={[
                  styles.backupInput,
                  {
                    backgroundColor: theme.bgCanvas,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
              <AppButton
                label={backupBusy ? 'Verifying...' : 'Verify Backup Code'}
                variant="primary"
                loading={backupBusy}
                disabled={backupCode.replace(/[^A-Z0-9]/g, '').length < 6}
                onPress={async () => {
                  setBackupBusy(true);
                  const res = await handleVerify(backupCode.trim());
                  setBackupBusy(false);
                  const verified =
                    typeof res === 'object' && res !== null ? res.ok : Boolean(res);
                  if (!verified) {
                    const errText =
                      typeof res === 'object' && res !== null ? res.error : undefined;
                    void notifyError();
                    setResendNotice({
                      tone: 'error',
                      text: errText || 'Invalid recovery backup code.',
                    });
                  } else {
                    void notifySuccess();
                    proceedToWorkspace();
                  }
                }}
              />
            </View>
          )}

          {isTotp ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void impactLight();
                setResendNotice(null);
                setBackupMode((v) => !v);
              }}
              style={[
                styles.backupToggleBtn,
                { borderColor: theme.border, backgroundColor: theme.bgSurface },
              ]}
            >
              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                {backupMode ? 'Back to 6-digit authenticator code' : 'Lost phone? Use 8-character backup code'}
              </AppText>
            </Pressable>
          ) : null}

          {isTotp ? (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: theme.bgInfoSoft, borderColor: theme.borderSubtle },
              ]}
            >
              <AppSymbol name="info.circle" size={15} color={theme.accentInfo} weight="semibold" />
              <AppText variant="caption" color={theme.accentInfo} style={styles.flex}>
                Authenticator app codes refresh automatically every 30 seconds.
              </AppText>
            </View>
          ) : null}

          {resendNotice ? (
            <View
              style={[
                styles.noticeBanner,
                {
                  backgroundColor:
                    resendNotice.tone === 'success'
                      ? theme.bgSuccessSoft
                      : theme.bgDangerSoft,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <AppSymbol
                name={
                  resendNotice.tone === 'success'
                    ? 'checkmark.circle'
                    : 'exclamationmark.circle'
                }
                size={15}
                color={
                  resendNotice.tone === 'success' ? theme.success : theme.danger
                }
                weight="semibold"
              />
              <AppText
                variant="captionSemiBold"
                color={
                  resendNotice.tone === 'success' ? theme.success : theme.danger
                }
                style={styles.flex}
              >
                {resendNotice.text}
              </AppText>
            </View>
          ) : null}

          <View style={styles.footerLinks}>
            <AppText variant="caption" color={theme.textSecondary}>
              Wrong account?
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change account"
              onPress={() => {
                void impactLight();
                router.replace('/auth/login');
              }}
              hitSlop={8}
              style={({ pressed }) => [
                styles.changeBtn,
                pressed && { backgroundColor: theme.bgSurfaceAlt },
              ]}
            >
              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                Change account
              </AppText>
            </Pressable>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  contentWrap: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 14,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  changeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  backupCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  backupInput: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    letterSpacing: 1.5,
  },
  backupToggleBtn: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  devOtpTextWrap: {
    gap: 2,
  },
  devOtpCode: {
    letterSpacing: 3,
    fontVariant: ['tabular-nums'],
  },
});
