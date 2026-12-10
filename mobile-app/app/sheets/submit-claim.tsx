import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function SubmitClaimSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate());
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyReimbursement({
        title: title.trim(),
        merchant: merchant.trim() || undefined,
        amount: Number(amount),
        expenseDate: expenseDate.trim() || todayIsoDate(),
        description: description.trim() || undefined,
      }),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-reimbursements'] });
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit expense claim.');
    },
  });

  const handleSubmit = () => {
    const parsedAmt = Number(amount);
    if (!title.trim()) {
      void notifyError();
      setErrorMsg('Enter an expense title (e.g., Client Travel).');
      return;
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      void notifyError();
      setErrorMsg('Enter a valid amount greater than 0.');
      return;
    }
    setErrorMsg(null);
    submitMutation.mutate();
  };

  return (
    <BottomSheetFrame
      title="Submit Expense Claim"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Submit Claim',
        disabled: submitMutation.isPending,
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <GroupedSection header="Claim Details">
          <GroupedRow>
            <AppText variant="captionSemiBold">Expense Title</AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Airport Cab / Client Lunch"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Amount (INR)</AppText>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="1250"
              placeholderTextColor={theme.textMuted}
              keyboardType="decimal-pad"
              autoCapitalize="none"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Merchant / Vendor (Optional)</AppText>
            <TextInput
              value={merchant}
              onChangeText={setMerchant}
              placeholder="Uber / IndiGo / Hotel"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="words"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow>
            <DatePickerField
              testID="claim-date-picker"
              label="Expense Date"
              value={expenseDate}
              onChange={setExpenseDate}
            />
          </GroupedRow>
          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Notes</AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Add bill reference or business justification"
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
          label="Submit Reimbursement Claim"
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
