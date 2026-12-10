import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const FIELD_CATEGORIES = [
  { key: 'phone', label: 'Phone Number' },
  { key: 'address', label: 'Address' },
  { key: 'bank_details', label: 'Bank Account' },
  { key: 'emergency_contact', label: 'Emergency Contact' },
  { key: 'personal_info', label: 'Personal Details' },
] as const;

export default function ProfileChangeRequestSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<string>('phone');
  const [proposedValue, setProposedValue] = useState('');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyProfileChangeRequest({
        fieldCategory: category,
        proposedValue: proposedValue.trim(),
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-profile-requests'] });
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit profile change request.');
    },
  });

  const handleSubmit = () => {
    if (!proposedValue.trim()) {
      void notifyError();
      setErrorMsg('Enter the updated value you want HR to apply.');
      return;
    }
    if (!reason.trim()) {
      void notifyError();
      setErrorMsg('Provide a brief reason for verification.');
      return;
    }
    setErrorMsg(null);
    submitMutation.mutate();
  };

  return (
    <BottomSheetFrame
      title="Profile Change Request"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Submit Request',
        disabled: submitMutation.isPending,
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <GroupedSection header="What do you want to update?">
          <GroupedRow isLast>
            <View style={styles.chipWrap}>
              {FIELD_CATEGORIES.map((c) => {
                const active = category === c.key;
                return (
                  <Pressable
                    key={c.key}
                    onPress={() => setCategory(c.key)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                    >
                      {c.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
        </GroupedSection>

        <GroupedSection header="Proposed Update">
          <GroupedRow>
            <AppText variant="captionSemiBold">New Value</AppText>
            <TextInput
              value={proposedValue}
              onChangeText={setProposedValue}
              placeholder="Enter updated phone, address, or bank info"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Verification Note</AppText>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Reason for HR approval"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
        </GroupedSection>

        {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

        <AppButton
          label="Submit for HR Approval"
          variant="primary"
          loading={submitMutation.isPending}
          onPress={handleSubmit}
        />
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
  },
});
