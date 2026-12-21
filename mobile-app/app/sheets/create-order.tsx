import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CreateMobileSalePayload, hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const PAYMENT_STATUSES = ['paid', 'partial', 'unpaid'] as const;
const PAYMENT_MODES = ['UPI', 'Cash', 'Card', 'Bank Transfer'] as const;

export default function CreateOrderSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [customerName, setCustomerName] = useState('');
  const [itemName, setItemName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<(typeof PAYMENT_STATUSES)[number]>('paid');
  const [partialPaidAmount, setPartialPaidAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<(typeof PAYMENT_MODES)[number]>('UPI');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateMobileSalePayload) => hrmsApi.createMobileSale(payload),
    onSuccess: async () => {
      notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['mobile-sales'] });
      router.back();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create order.');
      notifyError();
    },
  });

  const parsedQty = Math.max(1, Number.parseInt(qty, 10) || 1);
  const parsedPrice = Math.max(0, Number.parseFloat(price) || 0);
  const total = parsedQty * parsedPrice;

  const handleSubmit = () => {
    setErrorMsg(null);
    if (!customerName.trim()) {
      setErrorMsg('Customer name is required.');
      notifyError();
      return;
    }
    if (!itemName.trim() || parsedPrice <= 0) {
      setErrorMsg('Enter an item name and unit price greater than 0.');
      notifyError();
      return;
    }

    const parsedPartial = Number.parseFloat(partialPaidAmount);
    if (
      paymentStatus === 'partial' &&
      (!Number.isFinite(parsedPartial) || parsedPartial <= 0 || parsedPartial >= total)
    ) {
      setErrorMsg('Enter a partial paid amount greater than 0 and less than the order total.');
      notifyError();
      return;
    }

    createMutation.mutate({
      customerName: customerName.trim(),
      customer: customerName.trim(),
      type: 'pos',
      paymentStatus,
      paymentMode,
      paymentMethod: paymentMode,
      subtotal: total,
      discountAmt: 0,
      total,
      paidAmount:
        paymentStatus === 'paid'
          ? total
          : paymentStatus === 'partial'
            ? Math.round(parsedPartial * 100) / 100
            : 0,
      notes: notes.trim() || undefined,
      items: [
        {
          name: itemName.trim(),
          qty: parsedQty,
          price: parsedPrice,
        },
      ],
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen
        options={{
          title: total > 0 ? `Order · ₹${Math.round(total).toLocaleString('en-IN')}` : 'Quick Field Order',
        }}
      />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: createMutation.isPending,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'submit',
            icon: 'checkmark',
            accessibilityLabel: 'Submit Order',
            disabled: createMutation.isPending || !customerName.trim() || parsedPrice <= 0,
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
          <GroupedSection title="Customer & Item">
            <GroupedRow>
              <AppText variant="captionSemiBold">Customer Name *</AppText>
              <TextInput
                value={customerName}
                onChangeText={setCustomerName}
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                returnKeyType="next"
                placeholder="e.g. Acme Retail Pvt Ltd"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Line Item *</AppText>
              <TextInput
                value={itemName}
                onChangeText={setItemName}
                autoCapitalize="sentences"
                returnKeyType="next"
                placeholder="Product or service name"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <View style={styles.rowTwo}>
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Quantity</AppText>
                  <TextInput
                    value={qty}
                    onChangeText={setQty}
                    keyboardType="number-pad"
                    returnKeyType="next"
                    placeholder="1"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Unit Price (₹) *</AppText>
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="decimal-pad"
                    returnKeyType="next"
                    placeholder="1500"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>
            </GroupedRow>
          </GroupedSection>

          <GroupedSection title="Payment">
            <GroupedRow>
              <View style={styles.chipRow}>
                {PAYMENT_STATUSES.map((st) => {
                  const active = paymentStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setPaymentStatus(st)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {st.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            {paymentStatus === 'partial' ? (
              <GroupedRow>
                <AppText variant="captionSemiBold">Amount Collected (₹) *</AppText>
                <TextInput
                  value={partialPaidAmount}
                  onChangeText={setPartialPaidAmount}
                  keyboardType="decimal-pad"
                  placeholder={total > 0 ? `e.g. ${Math.round(total / 2)}` : 'Enter collected amount'}
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgCanvas,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </GroupedRow>
            ) : null}
            <GroupedRow>
              <View style={styles.chipRow}>
                {PAYMENT_MODES.map((m) => {
                  const active = paymentMode === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => setPaymentMode(m)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                          borderColor: active ? theme.accentInfo : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {m}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Order Notes</AppText>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                autoCapitalize="sentences"
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                placeholder="Delivery or invoice reference..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
          </GroupedSection>

          {errorMsg ? (
            <AppText variant="captionSemiBold" color={theme.danger}>
              {errorMsg}
            </AppText>
          ) : null}

          {Platform.OS === 'web' ? (
            <AppButton
              label={
                createMutation.isPending
                  ? 'Creating Order...'
                  : `Submit Order${total > 0 ? ` · ₹${Math.round(total).toLocaleString('en-IN')}` : ''}`
              }
              variant="primary"
              loading={createMutation.isPending}
              onPress={handleSubmit}
            />
          ) : null}
        </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
