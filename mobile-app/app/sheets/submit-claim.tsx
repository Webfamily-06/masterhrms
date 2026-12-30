import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { todayIsoDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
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
  const [titleErr, setTitleErr] = useState<string | null>(null);
  const [amountErr, setAmountErr] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const submitMutation = useMutation({
    mutationFn: async () => {
      let uploadedReceiptUrl: string | undefined;
      if (receipt) {
        // FIX-044: Upload binary receipt via R2 flow first; abort claim creation if upload fails
        if (!receipt.uri) {
          throw new Error('Selected receipt file has no readable path. Please pick the receipt again.');
        }
        setUploadingReceipt(true);
        try {
          const uploaded = await hrmsApi.uploadExpenseReceipt({
            uri: receipt.uri,
            name: receipt.name,
            mimeType: receipt.mimeType,
            sizeBytes: receipt.size,
          });
          uploadedReceiptUrl = uploaded.receiptUrl;
        } finally {
          setUploadingReceipt(false);
        }
      }

      return hrmsApi.submitMyReimbursement({
        title: title.trim(),
        category,
        merchant: merchant.trim() || undefined,
        amount: Number(amount.replace(/,/g, '')),
        expenseDate: expenseDate.trim() || todayIsoDate(),
        description: [category, description.trim(), receipt ? `Receipt: ${receipt.name}` : null]
          .filter(Boolean)
          .join(' · '),
        receiptUrl: uploadedReceiptUrl,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      showSuccessToast('Expense claim submitted', 'Routed to your manager for approval.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-reimbursements'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-reimbursements-loans'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to submit expense claim.';
      setErrorMsg(msg);
      showErrorToast('Submission failed', msg);
    },
  });

  const handleSubmit = () => {
    const parsedAmt = Number(amount.replace(/,/g, ''));
    let valid = true;
    if (!title.trim()) {
      setTitleErr('Enter an expense title (e.g., Client Travel).');
      valid = false;
    } else {
      setTitleErr(null);
    }
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setAmountErr('Enter a valid amount greater than ₹0.');
      valid = false;
    } else {
      setAmountErr(null);
    }
    if (!valid) {
      void notifyError();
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
        disabled: submitMutation.isPending || uploadingReceipt,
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
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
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
            <AppInput
              label="Expense Title"
              required
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                if (titleErr) setTitleErr(null);
              }}
              placeholder="e.g., Airport Cab / Client Lunch"
              autoCapitalize="sentences"
              maxLength={120}
              returnKeyType="next"
              error={titleErr}
            />
          </GroupedRow>
          <GroupedRow>
            <AppInput
              variant="currency"
              label="Amount (INR)"
              required
              value={amount}
              onChangeText={(v) => {
                setAmount(v);
                if (amountErr) setAmountErr(null);
              }}
              placeholder="1,250"
              returnKeyType="next"
              error={amountErr}
            />
          </GroupedRow>
          <GroupedRow>
            <AppInput
              label="Merchant / Vendor (Optional)"
              value={merchant}
              onChangeText={setMerchant}
              placeholder="Uber / IndiGo / Hotel"
              textContentType="organizationName"
              autoCapitalize="words"
              maxLength={100}
              returnKeyType="next"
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
            <AnimatedMobileFileUpload
              compact
              title="Receipt proof"
              subtitle="Invoice photo or PDF (max 10 MB)"
              attachment={receipt}
              onAttach={(file) => {
                setReceipt(file);
                setErrorMsg(null);
              }}
              onRemove={() => setReceipt(null)}
              sources={['library', 'camera', 'document']}
            />
          </GroupedRow>
          <GroupedRow isLast>
            <AppInput
              variant="multiline"
              label="Business Justification / Notes"
              value={description}
              onChangeText={setDescription}
              placeholder="Add bill reference or business justification"
              autoCapitalize="sentences"
              maxLength={200}
              showCounter
            />
          </GroupedRow>
        </GroupedSection>

        {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

        <AppButton
          label={uploadingReceipt ? 'Uploading Receipt...' : 'Submit Reimbursement Claim'}
          variant="primary"
          loading={submitMutation.isPending || uploadingReceipt}
          onPress={handleSubmit}
        />
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
