import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField, TimePickerField } from '@/components/ui/picker-fields';
import { RadioCardGroup, type RadioCardOption } from '@/components/ui/radio-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { notifyError, notifySuccess } from '@/utils/haptics';

type RegTypeKey = 'missed_check_in' | 'missed_check_out' | 'missed_both' | 'time_correction';

const REG_TYPE_OPTIONS: readonly RadioCardOption<RegTypeKey>[] = [
  {
    value: 'missed_check_in',
    title: 'Missed Check-In',
    subtitle: 'Add a missing arrival punch time',
    icon: 'clock',
  },
  {
    value: 'missed_check_out',
    title: 'Missed Check-Out',
    subtitle: 'Add a missing departure punch time',
    icon: 'clock',
  },
  {
    value: 'missed_both',
    title: 'Missed Both Punches',
    subtitle: 'Submit full shift check-in and check-out times',
    icon: 'calendar.badge.clock',
  },
  {
    value: 'time_correction',
    title: 'Time Correction',
    subtitle: 'Correct inaccurate biometric or field punch times',
    icon: 'pencil',
  },
];

function computeHoursDiff(startHm: string, endHm: string): number | null {
  const m1 = /^(\d{1,2}):(\d{2})$/.exec(startHm.trim());
  const m2 = /^(\d{1,2}):(\d{2})$/.exec(endHm.trim());
  if (!m1 || !m2) return null;
  const startMin = Number(m1[1]) * 60 + Number(m1[2]);
  const endMin = Number(m2[1]) * 60 + Number(m2[2]);
  if (endMin <= startMin) return null;
  return Math.round(((endMin - startMin) / 60) * 100) / 100;
}

export default function SubmitRegularizationSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mode } = useLocalSearchParams<{ mode?: string }>();

  const initialKind: 'regularize' | 'WFH' | 'OVERTIME' =
    String(mode || '').toLowerCase() === 'overtime'
      ? 'OVERTIME'
      : String(mode || '').toLowerCase() === 'wfh'
        ? 'WFH'
        : 'regularize';

  const [kind, setKind] = useState<'regularize' | 'WFH' | 'OVERTIME'>(initialKind);
  const [regType, setRegType] = useState<RegTypeKey>('missed_check_in');
  const [date, setDate] = useState(todayIsoDate());
  const [toDate, setToDate] = useState(todayIsoDate());
  const [proposedIn, setProposedIn] = useState('09:30');
  const [proposedOut, setProposedOut] = useState('18:30');
  const [otStart, setOtStart] = useState('18:30');
  const [otEnd, setOtEnd] = useState('20:30');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const computedOtHours = useMemo(() => computeHoursDiff(otStart, otEnd), [otStart, otEnd]);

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
      if (kind === 'OVERTIME') {
        return hrmsApi.createMyAttendanceRequest({
          type: 'OVERTIME',
          date: date.trim(),
          startTime: otStart.trim(),
          endTime: otEnd.trim(),
          hours: computedOtHours ?? 1,
          reason: reason.trim(),
        });
      }
      return hrmsApi.createMyAttendanceRequest({
        type: 'WFH',
        date: date.trim(),
        fromDate: date.trim(),
        toDate: (toDate || date).trim(),
        reason: reason.trim(),
      });
    },
    onSuccess: async () => {
      notifySuccess();
      showSuccessToast(
        kind === 'regularize'
          ? 'Regularization submitted'
          : kind === 'OVERTIME'
            ? 'Overtime request submitted'
            : 'WFH request submitted',
        'Sent to your reporting manager for review.'
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-regularizations'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-attendance-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-att-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit attendance request.');
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    setReasonError(null);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      notifyError();
      setErrorMsg('Enter date as YYYY-MM-DD.');
      return;
    }

    if (kind === 'regularize' && regType !== 'missed_check_in' && regType !== 'missed_check_out') {
      if (computeHoursDiff(proposedIn, proposedOut) === null) {
        notifyError();
        setErrorMsg('Corrected check-out time must be later than check-in time.');
        return;
      }
    }

    if (kind === 'OVERTIME' && (computedOtHours === null || computedOtHours < 0.25 || computedOtHours > 16)) {
      notifyError();
      setErrorMsg('Overtime end time must be later than start time (0.25 to 16 hours).');
      return;
    }

    if (kind === 'WFH' && toDate && toDate < date) {
      notifyError();
      setErrorMsg('WFH end date must be on or after the start date.');
      return;
    }

    if (reason.trim().length < 3) {
      notifyError();
      setReasonError('Please enter at least 3 characters explaining your request.');
      return;
    }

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
          onChange={(next) => {
            setKind(next);
            setErrorMsg(null);
          }}
          options={[
            { key: 'regularize', label: 'Regularize' },
            { key: 'OVERTIME', label: 'Overtime' },
            { key: 'WFH', label: 'WFH' },
          ]}
        />

        {kind === 'regularize' ? (
          <View style={styles.sectionBlock}>
            <AppText variant="captionSemiBold" color={theme.textSecondary}>
              REGULARIZATION TYPE
            </AppText>
            <RadioCardGroup
              testID="regularization-type-group"
              options={REG_TYPE_OPTIONS}
              value={regType}
              onChange={setRegType}
            />
          </View>
        ) : null}

        <GroupedSection header="Schedule & Window" disableViewToggle>
          <GroupedRow>
            <DatePickerField
              testID="reg-date-picker"
              label={kind === 'WFH' ? 'From Date' : kind === 'OVERTIME' ? 'Overtime Date' : 'Attendance Date'}
              value={date}
              onChange={(iso) => {
                setDate(iso);
                if (!toDate || toDate < iso) setToDate(iso);
              }}
            />
          </GroupedRow>

          {kind === 'WFH' ? (
            <GroupedRow isLast>
              <DatePickerField
                testID="wfh-to-date-picker"
                label="To Date"
                value={toDate}
                minDate={date}
                onChange={setToDate}
              />
            </GroupedRow>
          ) : null}

          {kind === 'regularize' && regType !== 'missed_check_out' ? (
            <GroupedRow isLast={regType === 'missed_check_in'}>
              <TimePickerField
                testID="reg-in-time-picker"
                label="Corrected Check-In Time"
                value={proposedIn}
                onChange={setProposedIn}
              />
            </GroupedRow>
          ) : null}

          {kind === 'regularize' && regType !== 'missed_check_in' ? (
            <GroupedRow isLast>
              <TimePickerField
                testID="reg-out-time-picker"
                label="Corrected Check-Out Time"
                value={proposedOut}
                onChange={setProposedOut}
              />
            </GroupedRow>
          ) : null}

          {kind === 'OVERTIME' ? (
            <>
              <GroupedRow>
                <TimePickerField
                  testID="ot-start-time-picker"
                  label="Overtime Start Time"
                  value={otStart}
                  onChange={setOtStart}
                />
              </GroupedRow>
              <GroupedRow>
                <TimePickerField
                  testID="ot-end-time-picker"
                  label="Overtime End Time"
                  value={otEnd}
                  onChange={setOtEnd}
                />
              </GroupedRow>
              <GroupedRow isLast>
                <View style={styles.otSummaryRow}>
                  <AppText variant="bodySemiBold" color={theme.textPrimary}>
                    Total Overtime
                  </AppText>
                  <AppBadge
                    label={computedOtHours !== null ? `${computedOtHours} hrs` : 'Invalid Window'}
                    tone={computedOtHours !== null ? 'success' : 'danger'}
                  />
                </View>
              </GroupedRow>
            </>
          ) : null}
        </GroupedSection>

        <AppInput
          testID="attendance-request-reason-input"
          label="Reason"
          required
          variant="multiline"
          value={reason}
          onChangeText={(txt) => {
            setReason(txt);
            if (reasonError) setReasonError(null);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="Explain missed punch, overtime deliverable, or WFH note"
          maxLength={200}
          showCounter
          error={reasonError}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="sentences"
          returnKeyType="done"
        />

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
  scroll: { padding: 16, paddingBottom: 32, gap: 16 },
  sectionBlock: { gap: 8 },
  otSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});
