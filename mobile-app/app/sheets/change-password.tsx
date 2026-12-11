import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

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
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requestOtpMutation = useMutation({
    mutationFn: () => hrmsApi.requestChangePasswordOtp(currentPassword),
    onSuccess: (res) => {
      void notifySuccess();
      setErrorMsg(null);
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
      await signOut();
      router.replace('/auth/login');
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to change password.');
    },
  });

  const handleRequestOtp = () => {
    if (!currentPassword.trim()) {
      void notifyError();
      setErrorMsg('Enter your current password first.');
      return;
    }
    setErrorMsg(null);
    requestOtpMutation.mutate();
  };

  const handleConfirmUpdate = () => {
    if (otp.trim().length < 6) {
      void notifyError();
      setErrorMsg('Enter the 6-digit confirmation OTP sent to your email.');
      return;
    }
    if (newPassword.length < 8) {
      void notifyError();
      setErrorMsg('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      void notifyError();
      setErrorMsg('New password and confirmation do not match.');
      return;
    }
    setErrorMsg(null);
    changePasswordMutation.mutate();
  };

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
            <AppText variant="captionSemiBold">Current Password</AppText>
            <View style={[styles.inputWrap, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Enter current password"
                placeholderTextColor={theme.textMuted}
                secureTextEntry={!showCurrent}
                autoComplete="current-password"
                textContentType="password"
                autoCapitalize="none"
                returnKeyType={step === 'verify' ? 'done' : 'next'}
                style={[styles.inputInner, { color: theme.textPrimary }]}
              />
              <Pressable
                onPress={() => {
                  impactLight();
                  setShowCurrent((v) => !v);
                }}
                hitSlop={10}
              >
                <AppSymbol name={showCurrent ? 'eye.slash' : 'eye'} size={18} color={theme.textMuted} />
              </Pressable>
            </View>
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
                <AppText variant="captionSemiBold">6-Digit Email OTP</AppText>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  placeholder="Enter 6-digit code"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  keyboardType="number-pad"
                  maxLength={6}
                  returnKeyType="next"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <AppText variant="captionSemiBold">New Password (min 8 chars)</AppText>
                <View style={[styles.inputWrap, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                  <TextInput
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="Enter new password"
                    placeholderTextColor={theme.textMuted}
                    secureTextEntry={!showNew}
                    autoComplete="new-password"
                    textContentType="newPassword"
                    autoCapitalize="none"
                    returnKeyType="next"
                    style={[styles.inputInner, { color: theme.textPrimary }]}
                  />
                  <Pressable
                    onPress={() => {
                      impactLight();
                      setShowNew((v) => !v);
                    }}
                    hitSlop={10}
                  >
                    <AppSymbol name={showNew ? 'eye.slash' : 'eye'} size={18} color={theme.textMuted} />
                  </Pressable>
                </View>
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Confirm New Password</AppText>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter new password"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showNew}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  autoCapitalize="none"
                  returnKeyType="done"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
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
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  flex: { flex: 1 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    marginTop: 4,
    gap: 8,
  },
  inputInner: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
    marginTop: 4,
  },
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
