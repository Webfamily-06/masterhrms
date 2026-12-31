import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { AnimatedMobileOtp, type MobileOtpVerifyResult } from '@/components/otp-verification';
import { AnimatedMobilePasswordStrength, LockSvg } from '@/components/password-strength';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { DarkTheme, LightTheme, Radius, Spacing } from '@/theme/tokens';
import { openMailComposer, openMailInbox } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isStrongPassword, STRONG_PASSWORD_MESSAGE } from '@/utils/password-policy';

type RecoveryStep = 'email' | 'otp' | 'reset';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const STEP_ITEMS: readonly { id: RecoveryStep; index: number; label: string }[] = [
  { id: 'email', index: 0, label: 'Email' },
  { id: 'otp', index: 1, label: 'Verify' },
  { id: 'reset', index: 2, label: 'Password' },
];

function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return trimmed;
  const name = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${name.slice(0, 1)}•••@${domain}`;
}

export default function ForgotPasswordRoute() {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string }>();
  const token = useAppStore((s) => s.token);
  const currentEmail = useAppStore((s) => s.user?.email);

  const initialEmail =
    typeof params.email === 'string' && params.email.trim()
      ? params.email.trim()
      : currentEmail || '';

  const [step, setStep] = useState<RecoveryStep>('email');
  const [email, setEmail] = useState(initialEmail);
  const [verifiedCode, setVerifiedCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const [sendingCode, setSendingCode] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const stepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loginTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigatedLoginRef = useRef(false);

  const isDark = theme.mode === 'dark';
  const hexPalette = isDark ? DarkTheme : LightTheme;
  const accentHex = hexPalette.accentInfo;
  const successHex = hexPalette.success;

  useEffect(() => {
    return () => {
      if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
      if (loginTimerRef.current) clearTimeout(loginTimerRef.current);
    };
  }, []);

  const navigateToLogin = useCallback(() => {
    if (navigatedLoginRef.current) return;
    navigatedLoginRef.current = true;
    if (loginTimerRef.current) {
      clearTimeout(loginTimerRef.current);
      loginTimerRef.current = null;
    }
    router.replace('/auth/login');
  }, [router]);

  const advanceToResetStep = useCallback(() => {
    if (stepTimerRef.current) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setStep('reset');
  }, []);

  const handleBack = () => {
    void impactLight();
    setErrorMsg(null);
    setInfoMsg(null);
    if (stepTimerRef.current) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    if (step === 'otp') {
      setVerifiedCode('');
      setStep('email');
      return;
    }
    if (step === 'reset' && !resetDone) {
      setStep('otp');
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/login');
    }
  };

  const handleSendCode = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      void notifyError();
      setErrorMsg('Enter your registered work email address.');
      return;
    }
    if (!EMAIL_RE.test(trimmed)) {
      void notifyError();
      setErrorMsg('Enter a valid email address (e.g., name@company.com).');
      return;
    }
    setSendingCode(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await hrmsApi.forgotPassword(trimmed);
      void notifySuccess();
      setEmail(trimmed);
      setVerifiedCode('');
      setStep('otp');
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to send reset code. Please check your email and try again.'
      );
    } finally {
      setSendingCode(false);
    }
  };

  const handleVerifyResetOtp = async (code: string): Promise<MobileOtpVerifyResult> => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await hrmsApi.verifyResetOtp(email.trim().toLowerCase(), code);
      if (res?.valid === false || res?.ok === false) {
        return {
          ok: false,
          error:
            typeof res.message === 'string'
              ? res.message
              : 'Invalid or expired verification code.',
        };
      }
      setVerifiedCode(code);
      setResetToken(typeof res?.resetToken === 'string' ? res.resetToken : '');
      stepTimerRef.current = setTimeout(() => {
        advanceToResetStep();
      }, 1450);
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Invalid or expired verification code.',
      };
    }
  };

  const handleResendCode = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await hrmsApi.forgotPassword(email.trim().toLowerCase());
      void notifySuccess();
      setInfoMsg(`A fresh 6-digit verification code was sent to ${maskEmail(email)}.`);
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to resend verification code right now.'
      );
    }
  };

  const handleResetPassword = async () => {
    if (!verifiedCode || verifiedCode.length < 6) {
      void notifyError();
      setErrorMsg('Verification code expired. Please verify your code again.');
      setStep('otp');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      void notifyError();
      setErrorMsg(STRONG_PASSWORD_MESSAGE);
      return;
    }
    if (newPassword !== confirmPassword) {
      void notifyError();
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    setResetting(true);
    setErrorMsg(null);
    try {
      await hrmsApi.resetPassword(
        email.trim().toLowerCase(),
        verifiedCode,
        newPassword,
        resetToken || undefined
      );
      void notifySuccess();
      setResetDone(true);
      loginTimerRef.current = setTimeout(() => {
        navigateToLogin();
      }, 2100);
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to update password. Please try again.'
      );
    } finally {
      setResetting(false);
    }
  };

  const handleContactSupport = () => {
    void impactLight();
    if (token) {
      router.push('/talento/help-support');
    } else {
      void openMailComposer('support@masterhrms.com', 'MasterHRMS Password Reset Help');
    }
  };

  const activeStepIndex = step === 'email' ? 0 : step === 'otp' ? 1 : 2;
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 6 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          testID="forgot-back"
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

        {/* 3-Step Recovery Progress Indicator */}
        <View
          style={[
            styles.stepperWrap,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          {STEP_ITEMS.map((item, idx) => {
            const completed = resetDone || item.index < activeStepIndex;
            const current = !resetDone && item.index === activeStepIndex;
            return (
              <React.Fragment key={item.id}>
                <View style={styles.stepChip}>
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor: completed
                          ? theme.success
                          : current
                            ? theme.accentInfo
                            : theme.bgSurfaceAlt,
                      },
                    ]}
                  >
                    {completed ? (
                      <AppSymbol
                        name="checkmark"
                        size={10}
                        color={theme.textOnBrand}
                        weight="bold"
                      />
                    ) : (
                      <AppText
                        variant="micro"
                        color={current ? theme.textOnBrand : theme.textMuted}
                      >
                        {item.index + 1}
                      </AppText>
                    )}
                  </View>
                  <AppText
                    variant="micro"
                    color={
                      completed
                        ? theme.success
                        : current
                          ? theme.textPrimary
                          : theme.textMuted
                    }
                  >
                    {item.label}
                  </AppText>
                </View>
                {idx < STEP_ITEMS.length - 1 ? (
                  <View
                    style={[
                      styles.stepConnector,
                      {
                        backgroundColor:
                          item.index < activeStepIndex || resetDone
                            ? theme.success
                            : theme.border,
                      },
                    ]}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 20) + 28 },
        ]}
      >
        <Animated.View
          layout={reduced ? undefined : LinearTransition.springify().damping(22).stiffness(240)}
          style={styles.contentWrap}
        >
          {/* STEP 1: Enter Email */}
          {step === 'email' ? (
            <Animated.View
              key="step-email"
              entering={reduced ? undefined : FadeInDown.duration(260)}
              style={[
                styles.card,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <View style={styles.heroCenter}>
                <LockSvg color={accentHex} locked={false} size={74} />
              </View>

              <View style={styles.headingBlock}>
                <AppText variant="h1" style={styles.center}>
                  Forgot password?
                </AppText>
                <AppText variant="body" color={theme.textSecondary} style={styles.center}>
                  Enter your work email and we’ll send a 6-digit verification code to reset your password.
                </AppText>
              </View>

              <View style={styles.fieldBlock}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Work Email
                </AppText>
                <View
                  style={[
                    styles.inputWrap,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      borderColor: errorMsg ? theme.danger : theme.border,
                    },
                  ]}
                >
                  <AppSymbol name="envelope" size={17} color={theme.textMuted} weight="medium" />
                  <TextInput
                    testID="forgot-email-input"
                    value={email}
                    onChangeText={(txt) => {
                      setEmail(txt);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    onBlur={() => setEmail((prev) => prev.trim())}
                    placeholder="name@company.com"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="email"
                    textContentType="emailAddress"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => void handleSendCode()}
                    style={[styles.inputInner, { color: theme.textPrimary }]}
                  />
                </View>
              </View>

              {errorMsg ? (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
                  ]}
                >
                  <AppSymbol
                    name="exclamationmark.circle"
                    size={15}
                    color={theme.danger}
                    weight="semibold"
                  />
                  <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                    {errorMsg}
                  </AppText>
                </View>
              ) : null}

              <AppButton
                testID="forgot-send-code-btn"
                label={sendingCode ? 'Sending Code...' : 'Send Verification Code'}
                variant="primary"
                loading={sendingCode}
                onPress={() => void handleSendCode()}
              />
            </Animated.View>
          ) : null}

          {/* STEP 2: Verify 6-Digit Reset OTP */}
          {step === 'otp' ? (
            <Animated.View
              key="step-otp"
              entering={reduced ? undefined : FadeInDown.duration(260)}
              style={styles.stepStack}
            >
              <AnimatedMobileOtp
                testID="forgot-otp-card"
                title="Check your email"
                subtitle={`Enter the 6-digit recovery code sent to ${maskEmail(email)}.`}
                verifiedTitle="Code verified"
                verifiedSubtitle="Great — now create a strong new password."
                submitLabel="Verify code"
                continueLabel="Set new password"
                showShield
                showSubmitButton
                showResend
                initialResendSeconds={30}
                autoFocus
                onVerify={handleVerifyResetOtp}
                onResend={handleResendCode}
                onContinue={advanceToResetStep}
              />

              {infoMsg ? (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: theme.bgSuccessSoft, borderColor: theme.borderSubtle },
                  ]}
                >
                  <AppSymbol
                    name="checkmark.circle"
                    size={15}
                    color={theme.success}
                    weight="semibold"
                  />
                  <AppText variant="captionSemiBold" color={theme.success} style={styles.flex}>
                    {infoMsg}
                  </AppText>
                </View>
              ) : null}

              {errorMsg ? (
                <View
                  style={[
                    styles.banner,
                    { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
                  ]}
                >
                  <AppSymbol
                    name="exclamationmark.circle"
                    size={15}
                    color={theme.danger}
                    weight="semibold"
                  />
                  <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                    {errorMsg}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.inlineActionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit email address"
                  onPress={() => {
                    void impactLight();
                    if (stepTimerRef.current) {
                      clearTimeout(stepTimerRef.current);
                      stepTimerRef.current = null;
                    }
                    setVerifiedCode('');
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setStep('email');
                  }}
                  style={({ pressed }) => [
                    styles.secondaryPill,
                    {
                      backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppSymbol name="pencil" size={13} color={theme.textSecondary} weight="semibold" />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Change email
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open mail app"
                  onPress={() => {
                    void impactLight();
                    void openMailInbox();
                  }}
                  style={({ pressed }) => [
                    styles.secondaryPill,
                    {
                      backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <AppSymbol name="envelope" size={13} color={theme.accentInfo} weight="semibold" />
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    Open Mail App
                  </AppText>
                </Pressable>
              </View>
            </Animated.View>
          ) : null}

          {/* STEP 3: Create New Strong Password */}
          {step === 'reset' ? (
            resetDone ? (
              <Animated.View
                key="step-reset-done"
                entering={reduced ? undefined : FadeInDown.duration(280)}
                style={[
                  styles.card,
                  styles.successCard,
                  { backgroundColor: theme.bgSurface, borderColor: theme.border },
                ]}
              >
                <LockSvg color={successHex} locked size={86} />
                <AppText variant="h1" style={styles.center}>
                  Password updated
                </AppText>
                <AppText variant="body" color={theme.textSecondary} style={styles.center}>
                  Your MasterHRMS password has been reset securely. Sign in with your new credentials.
                </AppText>
                <View style={styles.fullWidth}>
                  <AppButton
                    testID="forgot-return-login-btn"
                    label="Continue to Sign In"
                    variant="primary"
                    onPress={navigateToLogin}
                  />
                </View>
              </Animated.View>
            ) : (
              <Animated.View
                key="step-reset-form"
                entering={reduced ? undefined : FadeInDown.duration(260)}
                style={[
                  styles.card,
                  { backgroundColor: theme.bgSurface, borderColor: theme.border },
                ]}
              >
                <AnimatedMobilePasswordStrength
                  testID="forgot-password-strength"
                  showVaultHero
                  value={newPassword}
                  onChangeText={(next) => {
                    setNewPassword(next);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onSuggest={(suggested) => {
                    setConfirmPassword(suggested);
                    setErrorMsg(null);
                  }}
                  label="New Password"
                  placeholder="Create a strong password"
                  showSuggest
                />

                <View style={styles.fieldBlock}>
                  <AppText variant="captionSemiBold" color={theme.textSecondary}>
                    Confirm New Password
                  </AppText>
                  <View
                    style={[
                      styles.inputWrap,
                      {
                        backgroundColor: theme.bgSurfaceAlt,
                        borderColor: passwordsMismatch
                          ? theme.danger
                          : passwordsMatch
                            ? theme.success
                            : theme.border,
                      },
                    ]}
                  >
                    <AppSymbol name="lock" size={16} color={theme.textMuted} weight="medium" />
                    <TextInput
                      testID="forgot-confirm-password-input"
                      value={confirmPassword}
                      onChangeText={(txt) => {
                        setConfirmPassword(txt);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Re-enter new password"
                      placeholderTextColor={theme.textMuted}
                      secureTextEntry={!showConfirm}
                      autoComplete="new-password"
                      textContentType="newPassword"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleResetPassword()}
                      style={[styles.inputInner, { color: theme.textPrimary }]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        showConfirm ? 'Hide confirmation password' : 'Show confirmation password'
                      }
                      onPress={() => {
                        void impactLight();
                        setShowConfirm((v) => !v);
                      }}
                      hitSlop={8}
                    >
                      <AppSymbol
                        name={showConfirm ? 'eye.slash' : 'eye'}
                        size={18}
                        color={theme.textMuted}
                        weight="medium"
                      />
                    </Pressable>
                  </View>

                  {passwordsMatch ? (
                    <View style={styles.matchRow}>
                      <AppSymbol
                        name="checkmark.circle"
                        size={13}
                        color={theme.success}
                        weight="semibold"
                        filled
                      />
                      <AppText variant="micro" color={theme.success}>
                        Passwords match
                      </AppText>
                    </View>
                  ) : passwordsMismatch ? (
                    <View style={styles.matchRow}>
                      <AppSymbol
                        name="exclamationmark.circle"
                        size={13}
                        color={theme.danger}
                        weight="semibold"
                      />
                      <AppText variant="micro" color={theme.danger}>
                        Passwords do not match yet
                      </AppText>
                    </View>
                  ) : null}
                </View>

                {errorMsg ? (
                  <View
                    style={[
                      styles.banner,
                      { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
                    ]}
                  >
                    <AppSymbol
                      name="exclamationmark.circle"
                      size={15}
                      color={theme.danger}
                      weight="semibold"
                    />
                    <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                      {errorMsg}
                    </AppText>
                  </View>
                ) : null}

                <AppButton
                  testID="forgot-save-password-btn"
                  label={resetting ? 'Saving Password...' : 'Save New Password'}
                  variant="primary"
                  loading={resetting}
                  onPress={() => void handleResetPassword()}
                />
              </Animated.View>
            )
          ) : null}

          {/* Footer Navigation Links */}
          {!resetDone ? (
            <View style={styles.footerRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Sign In"
                onPress={() => {
                  void impactLight();
                  router.replace('/auth/login');
                }}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.footerLinkBtn,
                  pressed && { backgroundColor: theme.bgSurfaceAlt },
                ]}
              >
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  Back to Sign In
                </AppText>
              </Pressable>

              <View style={[styles.footerDot, { backgroundColor: theme.border }]} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Contact support"
                onPress={handleContactSupport}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.footerLinkBtn,
                  pressed && { backgroundColor: theme.bgSurfaceAlt },
                ]}
              >
                <AppText variant="captionSemiBold" color={theme.textSecondary}>
                  Need help?
                </AppText>
              </Pressable>
            </View>
          ) : null}
        </Animated.View>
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
  fullWidth: {
    width: '100%',
    marginTop: 6,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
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
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepConnector: {
    width: 12,
    height: 1.5,
    borderRadius: 1,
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
  stepStack: {
    gap: 12,
  },
  card: {
    borderRadius: Radius.xxl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxl,
    gap: 16,
  },
  successCard: {
    alignItems: 'center',
    gap: 12,
  },
  heroCenter: {
    alignItems: 'center',
    paddingTop: 2,
  },
  headingBlock: {
    gap: 6,
  },
  center: {
    textAlign: 'center',
  },
  fieldBlock: {
    gap: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    gap: 10,
  },
  inputInner: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  secondaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  footerLinkBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  footerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
