import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export default function ApplyLeaveSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState(todayIsoDate());
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ['ess-leave-catalog'],
    queryFn: () => hrmsApi.getLeaveCatalog(),
  });

  const leaveTypes = useMemo(() => {
    const raw = catalogQuery.data || {};
    const list = (raw.leaveTypes || raw.types || raw.balances || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [catalogQuery.data]);

  useEffect(() => {
    if (!leaveTypeId && leaveTypes.length > 0) {
      const firstId = asStr(leaveTypes[0].id || leaveTypes[0].leaveTypeId);
      if (firstId) setLeaveTypeId(firstId);
    }
  }, [leaveTypeId, leaveTypes]);

  const applyMutation = useMutation({
    mutationFn: () =>
      hrmsApi.applyLeave({
        leaveTypeId,
        startDate: startDate.trim(),
        endDate: endDate.trim() || startDate.trim(),
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-catalog'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit leave request.');
    },
  });

  const handleSubmit = () => {
    if (!leaveTypeId) {
      void notifyError();
      setErrorMsg('Select a leave type.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
      void notifyError();
      setErrorMsg('Enter start date as YYYY-MM-DD.');
      return;
    }
    if (!reason.trim()) {
      void notifyError();
      setErrorMsg('Please enter a brief reason for your leave.');
      return;
    }
    setErrorMsg(null);
    applyMutation.mutate();
  };

  return (
    <BottomSheetFrame
      title="Apply for Leave"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Submit Leave',
        disabled: applyMutation.isPending,
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {catalogQuery.isLoading ? (
          <ApprovalCardSkeleton count={2} />
        ) : catalogQuery.isError ? (
          <ErrorState
            message="Unable to load leave types and balances."
            onRetry={() => void catalogQuery.refetch()}
          />
        ) : leaveTypes.length === 0 ? (
          <EmptyState
            illustration="leave-requests"
            title="No Leave Types Available"
            message="Ask HR to configure leave types for your organization before applying."
          />
        ) : (
          <>
            <GroupedSection header="Leave Type">
              <GroupedRow isLast>
                <View style={styles.chipWrap}>
                  {leaveTypes.map((lt, idx) => {
                    const id = asStr(lt.id || lt.leaveTypeId, String(idx));
                    const name = asStr(lt.name || lt.leaveTypeName, 'Leave');
                    const rem = lt.remaining ?? lt.available ?? lt.balance;
                    const active = leaveTypeId === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setLeaveTypeId(id)}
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
                          {name}
                          {rem !== undefined ? ` (${asNum(rem, 0)})` : ''}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </GroupedRow>
            </GroupedSection>

            <GroupedSection header="Dates & Reason">
              <GroupedRow>
                <DatePickerField
                  testID="leave-start-date-picker"
                  label="Start Date"
                  value={startDate}
                  onChange={(iso) => {
                    setStartDate(iso);
                    if (!endDate || endDate < iso) setEndDate(iso);
                  }}
                />
              </GroupedRow>
              <GroupedRow>
                <DatePickerField
                  testID="leave-end-date-picker"
                  label="End Date"
                  value={endDate}
                  minDate={startDate}
                  onChange={setEndDate}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Reason</AppText>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Brief reason for your manager"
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
              label="Submit Leave Application"
              variant="primary"
              loading={applyMutation.isPending}
              onPress={handleSubmit}
            />
          </>
        )}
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
