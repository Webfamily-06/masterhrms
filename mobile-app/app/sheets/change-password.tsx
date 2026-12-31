import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { AnimatedMobileOtp } from '@/components/otp-verification';
import { AnimatedMobilePasswordStrength } from '@/components/password-strength';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isStrongPassword, STRONG_PASSWORD_MESSAGE } from '@/utils/password-policy';

export default function ChangePasswordSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const signOut = useAppStore((s) => s.signOut);

  const [step, setStep] = useState<'verify' | 'update'>('verify');
  const [currentPassword, setCurrentPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const requestOtpMutation = useMutation({
    mutationFn: () => hrmsApi.requestChangePasswordOtp(currentPassword),
    onSuccess: (res) => {
      void notifySuccess();
      setErrorMsg(null);
      setOtpError(null);
      setInfoMsg(
        typeof res?.message === 'string'
          ? res.message
          : `A 6-digit verification OTP has been sent to ${user?.email || 'your email'}.`
      );
      setStep('update');
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send confirmation OTP.');
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: () =>
      hrmsApi.changePassword({
        currentPassword,
        newPassword,
        otp,
      }),
    onSuccess: async () => {
      void notifySuccess();
      showSuccessToast('Password updated', 'Sign in with your new password.');
      await signOut();
      router.replace('/auth/login');
    },
    onError: (err: unknown) => {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to change password.';
      setErrorMsg(msg);
      if (/otp|code|expired/i.test(msg)) {
        setOtpError(msg);
      }
    },
  });

  const handleRequestOtp = () => {
    if (!currentPassword) {
      void notifyError();
      setErrorMsg('Enter your current password first.');
      return;
    }
    setErrorMsg(null);
    requestOtpMutation.mutate();
  };

  const handleResendOtp = async () => {
    if (!currentPassword) {
      void notifyError();
      setErrorMsg('Enter your current password to resend the OTP.');
      return;
    }
    try {
      await requestOtpMutation.mutateAsync();
    } catch {
      // Error state is handled inline by requestOtpMutation.onError
    }
  };

  const handleConfirmUpdate = () => {
    if (otp.trim().length < 6) {
      void notifyError();
      const msg = 'Enter the 6-digit confirmation OTP sent to your email.';
      setErrorMsg(msg);
      setOtpError(msg);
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
    setErrorMsg(null);
    setOtpError(null);
    changePasswordMutation.mutate();
  };

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <BottomSheetFrame
      title="Change Password"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: step === 'verify' ? 'Send OTP' : 'Save Password',
        disabled: requestOtpMutation.isPending || changePasswordMutation.isPending,
        onPress: step === 'verify' ? handleRequestOtp : handleConfirmUpdate,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <GroupedSection header="Step 1 · Verify Current Password" disableViewToggle>
          <GroupedRow isLast>
            <AppInput
              variant="password"
              label="Current Password"
              required
              value={currentPassword}
              onChangeText={(v) => {
                setCurrentPassword(v);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Enter current password"
              autoComplete="current-password"
              textContentType="password"
              returnKeyType={step === 'verify' ? 'done' : 'next'}
              onSubmitEditing={() => {
                if (step === 'verify') handleRequestOtp();
              }}
            />
          </GroupedRow>
        </GroupedSection>

        {infoMsg ? (
          <View style={[styles.banner, { backgroundColor: theme.bgInfoSoft }]}>
            <AppSymbol name="info.circle" size={16} color={theme.accentInfo} />
            <AppText variant="captionSemiBold" color={theme.accentInfo} style={styles.flex}>
              {infoMsg}
            </AppText>
          </View>
        ) : null}

        {step === 'verify' ? (
          <AppButton
            label={requestOtpMutation.isPending ? 'Sending OTP...' : 'Send Email Confirmation OTP'}
            variant="primary"
            loading={requestOtpMutation.isPending}
            onPress={handleRequestOtp}
          />
        ) : (
          <>
            <GroupedSection header="Step 2 · Email OTP & New Password" disableViewToggle>
              <GroupedRow>
                <AnimatedMobileOtp
                  testID="change-password-otp"
                  embedded
                  showShield={false}
                  showSubmitButton={false}
                  showResend
                  title="6-Digit Email OTP"
                  subtitle={`Enter the confirmation code sent to ${user?.email || 'your email'}.`}
                  value={otp}
                  onChange={(code) => {
                    setOtp(code);
                    if (otpError) setOtpError(null);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onResend={handleResendOtp}
                  initialResendSeconds={30}
                  errorMessage={otpError}
                />
              </GroupedRow>

              <GroupedRow>
                <AnimatedMobilePasswordStrength
                  testID="change-password-strength"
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
                  showLock
                  showSuggest
                />
              </GroupedRow>

              <GroupedRow isLast>
                <AppInput
                  variant="password"
                  label="Confirm New Password"
                  required
                  value={confirmPassword}
                  onChangeText={(v) => {
                    setConfirmPassword(v);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Re-enter new password"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={handleConfirmUpdate}
                  error={passwordsMismatch ? 'Passwords do not match yet.' : null}
                  helperText={passwordsMatch ? 'Passwords match.' : undefined}
                />
              </GroupedRow>
            </GroupedSection>

            <AppButton
              label={changePasswordMutation.isPending ? 'Updating Password...' : 'Confirm & Update Password'}
              variant="primary"
              loading={changePasswordMutation.isPending}
              onPress={handleConfirmUpdate}
            />
          </>
        )}

        {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  flex: { flex: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
});
