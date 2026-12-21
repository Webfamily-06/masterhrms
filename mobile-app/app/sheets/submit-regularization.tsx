import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const REG_TYPES = [
  { key: 'missed_check_in', label: 'Missed Check-In' },
  { key: 'missed_check_out', label: 'Missed Check-Out' },
  { key: 'missed_both', label: 'Missed Both' },
  { key: 'time_correction', label: 'Time Correction' },
] as const;

export default function SubmitRegularizationSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [kind, setKind] = useState<'regularize' | 'WFH' | 'OVERTIME'>('regularize');
  const [regType, setRegType] = useState<(typeof REG_TYPES)[number]['key']>('missed_check_in');
  const [date, setDate] = useState(todayIsoDate());
  const [proposedIn, setProposedIn] = useState('09:30');
  const [proposedOut, setProposedOut] = useState('18:30');
  const [hours, setHours] = useState('2');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (kind === 'regularize') {
        return hrmsApi.createMyRegularization({
          attendanceDate: date.trim(),
          regularizationType: regType,
          proposedIn: regType === 'missed_check_out' ? undefined : proposedIn.trim() || undefined,
          proposedOut: regType === 'missed_check_in' ? undefined : proposedOut.trim() || undefined,
          reason: reason.trim(),
        });
      }
      return hrmsApi.createMyAttendanceRequest({
        type: kind,
        date: date.trim(),
        fromDate: date.trim(),
        toDate: date.trim(),
        hours: kind === 'OVERTIME' ? Number(hours) || 1 : undefined,
        reason: reason.trim(),
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-regularizations'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-attendance-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-att-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit attendance request.');
    },
  });

  const handleSubmit = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      void notifyError();
      setErrorMsg('Enter date as YYYY-MM-DD.');
      return;
    }
    if (!reason.trim()) {
      void notifyError();
      setErrorMsg('Please provide a reason for your request.');
      return;
    }
    setErrorMsg(null);
    submitMutation.mutate();
  };

  return (
    <BottomSheetFrame
      title="Attendance Request"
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
        <SegmentedControl
          value={kind}
          onChange={setKind}
          options={[
            { key: 'regularize', label: 'Regularize' },
            { key: 'WFH', label: 'WFH' },
            { key: 'OVERTIME', label: 'Overtime' },
          ]}
        />

        {kind === 'regularize' ? (
          <GroupedSection header="Regularization Type" disableViewToggle>
            <GroupedRow isLast>
              <View style={styles.chipWrap}>
                {REG_TYPES.map((rt) => {
                  const active = regType === rt.key;
                  return (
                    <Pressable
                      key={rt.key}
                      onPress={() => {
                        impactLight();
                        setRegType(rt.key);
                      }}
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
                        {rt.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        <GroupedSection header="Request Details" disableViewToggle>
          <GroupedRow>
            <DatePickerField
              testID="reg-date-picker"
              label="Attendance Date"
              value={date}
              onChange={setDate}
            />
          </GroupedRow>

          {kind === 'regularize' && regType !== 'missed_check_out' ? (
            <GroupedRow>
              <TimePickerField
                testID="reg-in-time-picker"
                label="Corrected Check-In Time"
                value={proposedIn}
                onChange={setProposedIn}
              />
            </GroupedRow>
          ) : null}

          {kind === 'regularize' && regType !== 'missed_check_in' ? (
            <GroupedRow>
              <TimePickerField
                testID="reg-out-time-picker"
                label="Corrected Check-Out Time"
                value={proposedOut}
                onChange={setProposedOut}
              />
            </GroupedRow>
          ) : null}

          {kind === 'OVERTIME' ? (
            <GroupedRow>
              <AppText variant="captionSemiBold">Overtime Hours</AppText>
              <TextInput
                value={hours}
                onChangeText={setHours}
                placeholder="2"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="decimal-pad"
                autoCapitalize="none"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
          ) : null}

          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Reason</AppText>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Explain missed punch, WFH, or overtime task"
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
          label={
            kind === 'regularize'
              ? 'Submit Regularization'
              : kind === 'WFH'
                ? 'Submit WFH Request'
                : 'Submit Overtime Request'
          }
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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
    marginTop: 4,
  },
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
    marginTop: 4,
  },
});
