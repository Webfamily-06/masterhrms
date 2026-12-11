import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { pickProofAttachment, type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const EXPENSE_CATEGORIES = ['Travel', 'Meals', 'Accommodation', 'Client Meeting', 'Office Supplies', 'Other'] as const;

export default function SubmitClaimSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>('Travel');
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate());
  const [description, setDescription] = useState('');
  const [receipt, setReceipt] = useState<PickedProofAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyReimbursement({
        title: title.trim(),
        category,
        merchant: merchant.trim() || undefined,
        amount: Number(amount),
        expenseDate: expenseDate.trim() || todayIsoDate(),
        description: [category, description.trim(), receipt ? `Receipt: ${receipt.name}` : null]
          .filter(Boolean)
          .join(' · '),
        receiptUrl: receipt?.dataUrl,
      }),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-reimbursements'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-reimbursements-loans'] }),
      ]);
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
        <GroupedSection header="Expense Category" disableViewToggle>
          <GroupedRow isLast>
            <View style={styles.chipWrap}>
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      impactLight();
                      setCategory(cat);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                      {cat}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
        </GroupedSection>

        <GroupedSection header="Claim Details" disableViewToggle>
          <GroupedRow>
            <AppText variant="captionSemiBold">Expense Title</AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Airport Cab / Client Lunch"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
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
              autoComplete="off"
              textContentType="none"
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
              autoComplete="off"
              textContentType="organizationName"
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
          <GroupedRow>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <AppText variant="captionSemiBold">Receipt Proof</AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  {receipt ? receipt.name : 'Attach photo of receipt (optional)'}
                </AppText>
              </View>
              <View style={styles.inlineRow}>
                <Pressable
                  onPress={async () => {
                    try {
                      const picked = await pickProofAttachment('library');
                      if (picked) setReceipt(picked);
                    } catch (e: unknown) {
                      setErrorMsg(e instanceof Error ? e.message : 'Unable to attach receipt.');
                    }
                  }}
                  style={[styles.pillBtn, { backgroundColor: theme.bgBrandSoft }]}
                >
                  <AppSymbol name="arrow.up.doc" size={14} color={theme.brandPrimary} weight="semibold" />
                  <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                    {receipt ? 'Change' : 'Attach'}
                  </AppText>
                </Pressable>
                {receipt ? (
                  <Pressable onPress={() => setReceipt(null)} style={[styles.pillBtn, { backgroundColor: theme.bgDangerSoft }]}>
                    <AppSymbol name="xmark" size={13} color={theme.danger} weight="semibold" />
                  </Pressable>
                ) : null}
              </View>
            </View>
          </GroupedRow>
          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Notes</AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Add bill reference or business justification"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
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
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  flex: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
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
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
    marginTop: 4,
  },
});
