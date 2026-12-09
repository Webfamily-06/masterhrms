import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { OtpInput } from '@/components/ui/otp-input';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';

export default function ForgotPasswordScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const confirmPasswordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const handleRequestCode = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter your registered work email.');
      return;
    }
    setLoading(true);
    try {
      await hrmsApi.forgotPassword(email);
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyResetCode = async () => {
    setError(null);
    if (code.length < 6) {
      setError('Enter the 6-digit recovery code.');
      return;
    }
    setLoading(true);
    try {
      await hrmsApi.verifyResetOtp(email, code);
      setStep(3);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid or expired reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError(null);
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await hrmsApi.resetPassword(email, code, newPassword);
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Reset Password' }} />
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
          <View style={styles.stepRow}>
            {[
              [1, '1. Email'],
              [2, '2. Verify OTP'],
              [3, '3. New Pass'],
            ].map(([n, label]) => {
              const active = step === n;
              const passed = step > Number(n) || done;
              return (
                <View
                  key={label}
                  style={[
                    styles.stepChip,
                    {
                      backgroundColor: passed
                        ? theme.bgSuccessSoft
                        : active
                          ? theme.bgBrandSoft
                          : theme.bgSurface,
                      borderColor: passed
                        ? theme.success
                        : active
                          ? theme.brandPrimary
                          : theme.border,
                    },
                  ]}
                >
                  <AppText
                    variant="micro"
                    color={
                      passed
                        ? theme.success
                        : active
                          ? theme.brandPrimary
                          : theme.textSecondary
                    }
                  >
                    {label}
                  </AppText>
                </View>
              );
            })}
          </View>

          {done ? (
            <AppCard padding={24} style={styles.doneCard}>
              <View style={[styles.iconBox, { backgroundColor: theme.bgSuccessSoft }]}>
                <AppSymbol name="checkmark.circle" size={32} color={theme.success}  weight="medium" filled />
              </View>
              <AppText variant="h2" style={styles.centerText}>
                Password Updated
              </AppText>
              <AppText variant="body" color={theme.textSecondary} style={styles.centerText}>
                Your password has been reset and previous device sessions were revoked securely.
              </AppText>
              <AppButton
                label="Back to Sign In"
                variant="primary"
                onPress={() => router.replace('/auth/login')}
                style={styles.fullWidth}
              />
            </AppCard>
          ) : (
            <>
              <View style={[styles.iconBox, { backgroundColor: theme.bgInfoSoft }]}>
                <AppSymbol name="key" size={26} color={theme.accentInfo}  weight="medium" />
              </View>

              <View style={styles.copy}>
                <AppText variant="h2">
                  {step === 1
                    ? 'Forgot your password?'
                    : step === 2
                      ? 'Enter 6-Digit Recovery Code'
                      : 'Create New Password'}
                </AppText>
                <AppText variant="body" color={theme.textSecondary}>
                  {step === 1
                    ? 'Enter your registered work email. We will send a 6-digit recovery code valid for 60 minutes.'
                    : step === 2
                      ? `Enter the verification code dispatched to ${email}.`
                      : 'Choose a strong password to protect your employee workspace.'}
                </AppText>
              </View>

              {error ? (
                <View
                  style={[
                    styles.errorBox,
                    { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
                  ]}
                >
                  <AppText variant="captionSemiBold" color={theme.danger} selectable>
                    {error}
                  </AppText>
                </View>
              ) : null}

              <AppCard padding={18} style={styles.formCard}>
                {step === 1 ? (
                  <>
                    <AppText variant="captionSemiBold">Registered Work Email</AppText>
                    <View
                      style={[
                        styles.inputWrap,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.accentInfo },
                      ]}
                    >
                      <AppSymbol name="envelope" size={18} color={theme.accentInfo}  weight="medium" />
                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        placeholder="Enter your registered email"
                        placeholderTextColor={theme.textMuted}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        textContentType="emailAddress"
                        returnKeyType="done"
                        onSubmitEditing={() => void handleRequestCode()}
                        style={[styles.input, { color: theme.textPrimary }]}
                      />
                    </View>
                    <AppButton
                      label="Send 6-Digit Reset Code"
                      variant="primary"
                      loading={loading}
                      onPress={() => void handleRequestCode()}
                    />
                  </>
                ) : null}

                {step === 2 ? (
                  <>
                    <OtpInput value={code} onChange={setCode} status="idle" />
                    <AppButton
                      label="Verify Recovery Code"
                      variant="primary"
                      loading={loading}
                      onPress={() => void handleVerifyResetCode()}
                    />
                  </>
                ) : null}

                {step === 3 ? (
                  <>
                    <AppText variant="captionSemiBold">New Password</AppText>
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="next"
                      onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                      placeholder="Minimum 8 characters"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.plainInput,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                    <AppText variant="captionSemiBold">Confirm Password</AppText>
                    <TextInput
                      ref={confirmPasswordRef}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="done"
                      onSubmitEditing={() => void handleResetPassword()}
                      placeholder="Repeat new password"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.plainInput,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                    <AppButton
                      label="Update Password"
                      variant="primary"
                      loading={loading}
                      onPress={() => void handleResetPassword()}
                    />
                  </>
                ) : null}
              </AppCard>
            </>
          )}
        </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 20,
    paddingBottom: 28,
    gap: 16,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.sm + 2,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { gap: 6 },
  errorBox: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  formCard: {
    gap: 14,
  },
  inputWrap: {
    height: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: { flex: 1, fontSize: 14, height: '100%' },
  plainInput: {
    height: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.2,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  doneCard: {
    alignItems: 'center',
    gap: 14,
    marginTop: 12,
  },
  centerText: { textAlign: 'center' },
  fullWidth: { width: '100%' },
});
